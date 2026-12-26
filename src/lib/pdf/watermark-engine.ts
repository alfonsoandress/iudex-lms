import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { materiales } from "@/db/schema/curriculum";
import { perfiles } from "@/db/schema/identity";
import { entregasPdf, solicitudesCopiaPdf } from "@/db/schema/operations";
import { formatMadridDateTime } from "@/lib/calendar/madrid";
import { sanitizeRelativeStoragePath } from "@/lib/media/accel-redirect";
import { hashDownloadToken, type PdfRequestEstado } from "./copy-request-service";

type Db = DatabaseConnection["db"];

const DELIVERY_TTL_MS = 48 * 60 * 60 * 1000;

// Strict concurrency = 1 queue to protect RAM/CPU on 2 GB Ubuntu Server.
let watermarkQueue: Promise<unknown> = Promise.resolve();

function runSerialized<T>(job: () => Promise<T>): Promise<T> {
  const next = watermarkQueue.then(job, job);
  watermarkQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/**
 * Stamps every page of a compiled PDF with a semi-transparent diagonal watermark,
 * a discrete forensic footer, and embedded PDF metadata using pdf-lib.
 */
export async function stampPersonalizedPdf(params: {
  sourceBytes: Uint8Array;
  studentName: string;
  studentDni: string | null;
  solicitudId: string;
  issuedAt?: Date;
}): Promise<Uint8Array> {
  const issuedAt = params.issuedAt ?? new Date();
  const issuedLabel = formatMadridDateTime(issuedAt);
  const identityLine = params.studentDni
    ? `${params.studentName} · ${params.studentDni}`
    : params.studentName;

  const pdfDoc = await PDFDocument.load(params.sourceBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  pdfDoc.setProducer("IUDEX Academia LMS");
  pdfDoc.setCreator("IUDEX Academia");
  pdfDoc.setSubject(`Copia nominal autorizada para ${identityLine}`);
  pdfDoc.setKeywords([
    "IUDEX",
    `solicitud:${params.solicitudId}`,
    `emitida:${issuedAt.toISOString()}`,
  ]);

  const pages = pdfDoc.getPages();
  for (const page of pages) {
    const { width, height } = page.getSize();

    page.drawText(`IUDEX Academia · ${identityLine}`, {
      x: width * 0.14,
      y: height * 0.42,
      size: 20,
      font,
      color: rgb(0.42, 0.11, 0.24),
      opacity: 0.18,
      rotate: degrees(32),
    });

    page.drawText(
      `Copia personal intransferible · ${identityLine} · ID ${params.solicitudId.slice(0, 8)} · ${issuedLabel}`,
      {
        x: 24,
        y: 14,
        size: 7.5,
        font,
        color: rgb(0.35, 0.38, 0.45),
        opacity: 0.65,
      },
    );
  }

  return pdfDoc.save();
}

export interface TeacherPdfRequestRow {
  id: string;
  estado: PdfRequestEstado;
  solicitadoEn: Date;
  revisadoEn: Date | null;
  motivoRechazo: string | null;
  alumnoNombre: string;
  alumnoEmail: string;
  alumnoDni: string | null;
  materialTitulo: string;
  nombreDescarga: string;
}

/**
 * Lists all student PDF copy requests for the teacher approval queue.
 */
export async function listTeacherPdfRequests(
  db: Db,
  actor: ActorContext,
): Promise<TeacherPdfRequestRow[]> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  return db
    .select({
      id: solicitudesCopiaPdf.id,
      estado: solicitudesCopiaPdf.estado,
      solicitadoEn: solicitudesCopiaPdf.solicitadoEn,
      revisadoEn: solicitudesCopiaPdf.revisadoEn,
      motivoRechazo: solicitudesCopiaPdf.motivoRechazo,
      alumnoNombre: perfiles.nombre,
      alumnoEmail: perfiles.email,
      alumnoDni: perfiles.dni,
      materialTitulo: materiales.tituloVisible,
      nombreDescarga: materiales.nombreDescarga,
    })
    .from(solicitudesCopiaPdf)
    .innerJoin(perfiles, eq(perfiles.id, solicitudesCopiaPdf.alumnoId))
    .innerJoin(materiales, eq(materiales.id, solicitudesCopiaPdf.materialId))
    .orderBy(desc(solicitudesCopiaPdf.solicitadoEn));
}

/**
 * Approves a pending PDF request, stamps a personalized copy with concurrency = 1,
 * persists it under pdfTmpPath, and creates a 48h single-use hashed token delivery.
 */
export async function approveAndStampPdfRequest(
  db: Db,
  actor: ActorContext,
  params: {
    solicitudId: string;
    mediaRootPath: string;
    pdfTmpPath: string;
  },
): Promise<
  | { status: "not_found" }
  | { status: "already_processed"; estado: PdfRequestEstado }
  | { status: "source_missing" }
  | { status: "ready"; entregaId: string; rawToken: string }
> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  return runSerialized(async () => {
    const [row] = await db
      .select({
        id: solicitudesCopiaPdf.id,
        estado: solicitudesCopiaPdf.estado,
        claveAlmacenamiento: materiales.claveAlmacenamiento,
        alumnoNombre: perfiles.nombre,
        alumnoDni: perfiles.dni,
      })
      .from(solicitudesCopiaPdf)
      .innerJoin(materiales, eq(materiales.id, solicitudesCopiaPdf.materialId))
      .innerJoin(perfiles, eq(perfiles.id, solicitudesCopiaPdf.alumnoId))
      .where(eq(solicitudesCopiaPdf.id, params.solicitudId))
      .limit(1);

    if (!row) {
      return { status: "not_found" };
    }

    if (row.estado !== "pendiente") {
      return { status: "already_processed", estado: row.estado };
    }

    const safeKey = sanitizeRelativeStoragePath(row.claveAlmacenamiento);
    const sourcePath = path.resolve(params.mediaRootPath, safeKey);

    let sourceBytes: Uint8Array;
    try {
      sourceBytes = await readFile(sourcePath);
    } catch {
      return { status: "source_missing" };
    }

    await db
      .update(solicitudesCopiaPdf)
      .set({
        estado: "generando",
        revisadoPor: actor.perfilId,
        revisadoEn: new Date(),
      })
      .where(eq(solicitudesCopiaPdf.id, row.id));

    const stampedBytes = await stampPersonalizedPdf({
      sourceBytes,
      studentName: row.alumnoNombre,
      studentDni: row.alumnoDni,
      solicitudId: row.id,
    });

    const filename = `${row.id}.pdf`;
    await mkdir(params.pdfTmpPath, { recursive: true });
    await writeFile(path.resolve(params.pdfTmpPath, filename), stampedBytes);

    const rawToken = randomBytes(24).toString("base64url");
    const tokenHash = hashDownloadToken(rawToken);
    const expiraEn = new Date(Date.now() + DELIVERY_TTL_MS);

    const entregaId = await db.transaction(async (tx) => {
      const [delivery] = await tx
        .insert(entregasPdf)
        .values({
          solicitudId: row.id,
          rutaTemporal: filename,
          tokenCanjeHash: tokenHash,
          expiraEn,
        })
        .returning({ id: entregasPdf.id });

      await tx
        .update(solicitudesCopiaPdf)
        .set({ estado: "lista" })
        .where(eq(solicitudesCopiaPdf.id, row.id));

      return delivery!.id;
    });

    return { status: "ready", entregaId, rawToken };
  });
}

/**
 * Rejects a pending PDF copy request with an optional teacher reason.
 */
export async function rejectPdfRequest(
  db: Db,
  actor: ActorContext,
  params: { solicitudId: string; motivo: string | null },
): Promise<{ updated: boolean }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const rows = await db
    .update(solicitudesCopiaPdf)
    .set({
      estado: "rechazada",
      revisadoPor: actor.perfilId,
      revisadoEn: new Date(),
      motivoRechazo: params.motivo,
    })
    .where(
      and(
        eq(solicitudesCopiaPdf.id, params.solicitudId),
        eq(solicitudesCopiaPdf.estado, "pendiente"),
      ),
    )
    .returning({ id: solicitudesCopiaPdf.id });

  return { updated: rows.length > 0 };
}

/**
 * Deletes expired temporary PDF files from disk to preserve the 20 GB server disk.
 */
export async function cleanupExpiredTempPdfs(
  db: Db,
  params: { pdfTmpPath: string; now?: Date },
): Promise<{ cleanedCount: number }> {
  const now = params.now ?? new Date();
  const expired = await db
    .select({
      id: entregasPdf.id,
      rutaTemporal: entregasPdf.rutaTemporal,
    })
    .from(entregasPdf)
    .where(and(isNull(entregasPdf.limpiadoEn), lt(entregasPdf.expiraEn, now)));

  for (const item of expired) {
    const safeName = sanitizeRelativeStoragePath(item.rutaTemporal);
    await unlink(path.resolve(params.pdfTmpPath, safeName)).catch(
      () => undefined,
    );
    await db
      .update(entregasPdf)
      .set({ limpiadoEn: now })
      .where(eq(entregasPdf.id, item.id));
  }

  return { cleanedCount: expired.length };
}
