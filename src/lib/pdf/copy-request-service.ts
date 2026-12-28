import { createHash } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { getAuthorizedMaterialForDelivery } from "@/db/repositories/materials";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { materiales } from "@/db/schema/curriculum";
import { entregasPdf, solicitudesCopiaPdf } from "@/db/schema/operations";

type Db = DatabaseConnection["db"];

export type PdfRequestEstado =
  | "pendiente"
  | "aprobada"
  | "generando"
  | "lista"
  | "descargada"
  | "rechazada"
  | "expirada";

const ACTIVE_REQUEST_STATES: PdfRequestEstado[] = [
  "pendiente",
  "aprobada",
  "generando",
  "lista",
];

export interface StudentPdfRequestItem {
  id: string;
  materialId: string;
  tituloVisible: string;
  nombreDescarga: string;
  estado: PdfRequestEstado;
  motivoRechazo: string | null;
  solicitadoEn: Date;
  revisadoEn: Date | null;
  expiraEn: Date | null;
  canjeadoEn: Date | null;
}

export type CreatePdfRequestResult =
  | { status: "material_unavailable" }
  | { status: "created" | "reused"; request: StudentPdfRequestItem };

export type RedeemPdfDownloadResult =
  | { status: "not_found" }
  | { status: "not_ready"; estado: PdfRequestEstado }
  | { status: "invalid_token" }
  | { status: "expired" }
  | { status: "already_redeemed" }
  | {
      status: "redeemed";
      delivery: {
        solicitudId: string;
        entregaId: string;
        rutaTemporal: string;
        nombreDescarga: string;
        tituloVisible: string;
      };
    };

/**
 * Computes the SHA-256 hex digest of a raw one-time PDF download token.
 */
export function hashDownloadToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

async function fetchStudentRequestById(
  db: Db,
  alumnoId: string,
  solicitudId: string,
): Promise<StudentPdfRequestItem | null> {
  const [row] = await db
    .select({
      id: solicitudesCopiaPdf.id,
      materialId: solicitudesCopiaPdf.materialId,
      tituloVisible: materiales.tituloVisible,
      nombreDescarga: materiales.nombreDescarga,
      estado: solicitudesCopiaPdf.estado,
      motivoRechazo: solicitudesCopiaPdf.motivoRechazo,
      solicitadoEn: solicitudesCopiaPdf.solicitadoEn,
      revisadoEn: solicitudesCopiaPdf.revisadoEn,
      expiraEn: entregasPdf.expiraEn,
      canjeadoEn: entregasPdf.canjeadoEn,
    })
    .from(solicitudesCopiaPdf)
    .innerJoin(materiales, eq(materiales.id, solicitudesCopiaPdf.materialId))
    .leftJoin(entregasPdf, eq(entregasPdf.solicitudId, solicitudesCopiaPdf.id))
    .where(
      and(
        eq(solicitudesCopiaPdf.id, solicitudId),
        eq(solicitudesCopiaPdf.alumnoId, alumnoId),
      ),
    )
    .limit(1);

  return row ?? null;
}

/**
 * Creates a PDF personalized copy request for an authorized, currently published
 * PDF/esquema material, or idempotently returns the student's existing active request.
 */
export async function createOrReusePdfCopyRequest(
  db: Db,
  actor: ActorContext,
  materialId: string,
  now: Date = new Date(),
): Promise<CreatePdfRequestResult> {
  assertAuthorizedActor(actor);

  const material = await getAuthorizedMaterialForDelivery(
    db,
    actor,
    materialId,
    now,
  );
  if (
    !material ||
    (material.tipo !== "pdf" &&
      material.tipo !== "esquema" &&
      material.tipo !== "presentacion" &&
      material.tipo !== "preguntas_respuestas")
  ) {
    return { status: "material_unavailable" };
  }

  const [existing] = await db
    .select({ id: solicitudesCopiaPdf.id })
    .from(solicitudesCopiaPdf)
    .where(
      and(
        eq(solicitudesCopiaPdf.alumnoId, actor.perfilId),
        eq(solicitudesCopiaPdf.materialId, material.id),
        inArray(solicitudesCopiaPdf.estado, ACTIVE_REQUEST_STATES),
      ),
    )
    .limit(1);

  if (existing) {
    const item = await fetchStudentRequestById(db, actor.perfilId, existing.id);
    if (item) {
      return { status: "reused", request: item };
    }
  }

  const [inserted] = await db
    .insert(solicitudesCopiaPdf)
    .values({
      alumnoId: actor.perfilId,
      materialId: material.id,
      estado: "pendiente",
    })
    .onConflictDoNothing()
    .returning({ id: solicitudesCopiaPdf.id });

  if (inserted) {
    const item = await fetchStudentRequestById(db, actor.perfilId, inserted.id);
    if (item) {
      return { status: "created", request: item };
    }
  }

  // Concurrent duplicate request hit the partial unique index; return the active row.
  const [raced] = await db
    .select({ id: solicitudesCopiaPdf.id })
    .from(solicitudesCopiaPdf)
    .where(
      and(
        eq(solicitudesCopiaPdf.alumnoId, actor.perfilId),
        eq(solicitudesCopiaPdf.materialId, material.id),
        inArray(solicitudesCopiaPdf.estado, ACTIVE_REQUEST_STATES),
      ),
    )
    .limit(1);

  if (!raced) {
    return { status: "material_unavailable" };
  }

  const item = await fetchStudentRequestById(db, actor.perfilId, raced.id);
  if (!item) {
    return { status: "material_unavailable" };
  }

  return { status: "reused", request: item };
}

/**
 * Lists all PDF copy requests owned by the authenticated student without exposing
 * internal storage paths or token hashes.
 */
export async function listStudentPdfCopyRequests(
  db: Db,
  actor: ActorContext,
): Promise<StudentPdfRequestItem[]> {
  assertAuthorizedActor(actor);

  return db
    .select({
      id: solicitudesCopiaPdf.id,
      materialId: solicitudesCopiaPdf.materialId,
      tituloVisible: materiales.tituloVisible,
      nombreDescarga: materiales.nombreDescarga,
      estado: solicitudesCopiaPdf.estado,
      motivoRechazo: solicitudesCopiaPdf.motivoRechazo,
      solicitadoEn: solicitudesCopiaPdf.solicitadoEn,
      revisadoEn: solicitudesCopiaPdf.revisadoEn,
      expiraEn: entregasPdf.expiraEn,
      canjeadoEn: entregasPdf.canjeadoEn,
    })
    .from(solicitudesCopiaPdf)
    .innerJoin(materiales, eq(materiales.id, solicitudesCopiaPdf.materialId))
    .leftJoin(entregasPdf, eq(entregasPdf.solicitudId, solicitudesCopiaPdf.id))
    .where(eq(solicitudesCopiaPdf.alumnoId, actor.perfilId))
    .orderBy(desc(solicitudesCopiaPdf.solicitadoEn));
}

/**
 * Atomically redeems a single-use PDF delivery in PostgreSQL.
 * Guarantees at most one successful download even under concurrent requests.
 */
export async function redeemOneTimePdfDownload(
  db: Db,
  actor: ActorContext,
  params: {
    solicitudId: string;
    rawToken?: string;
    now?: Date;
  },
): Promise<RedeemPdfDownloadResult> {
  assertAuthorizedActor(actor);
  const now = params.now ?? new Date();

  return db.transaction(async (tx) => {
    const [requestRow] = await tx
      .select({
        id: solicitudesCopiaPdf.id,
        estado: solicitudesCopiaPdf.estado,
        nombreDescarga: materiales.nombreDescarga,
        tituloVisible: materiales.tituloVisible,
      })
      .from(solicitudesCopiaPdf)
      .innerJoin(materiales, eq(materiales.id, solicitudesCopiaPdf.materialId))
      .where(
        and(
          eq(solicitudesCopiaPdf.id, params.solicitudId),
          eq(solicitudesCopiaPdf.alumnoId, actor.perfilId),
        ),
      )
      .limit(1);

    if (!requestRow) {
      return { status: "not_found" };
    }

    if (requestRow.estado === "descargada") {
      return { status: "already_redeemed" };
    }

    if (requestRow.estado !== "lista") {
      return { status: "not_ready", estado: requestRow.estado };
    }

    const tokenCondition = params.rawToken
      ? eq(entregasPdf.tokenCanjeHash, hashDownloadToken(params.rawToken))
      : undefined;

    const [redeemed] = await tx
      .update(entregasPdf)
      .set({ canjeadoEn: now })
      .where(
        and(
          eq(entregasPdf.solicitudId, requestRow.id),
          isNull(entregasPdf.canjeadoEn),
          gt(entregasPdf.expiraEn, now),
          tokenCondition,
        ),
      )
      .returning({
        entregaId: entregasPdf.id,
        rutaTemporal: entregasPdf.rutaTemporal,
      });

    if (!redeemed) {
      const [deliveryState] = await tx
        .select({
          canjeadoEn: entregasPdf.canjeadoEn,
          expiraEn: entregasPdf.expiraEn,
          tokenCanjeHash: entregasPdf.tokenCanjeHash,
        })
        .from(entregasPdf)
        .where(eq(entregasPdf.solicitudId, requestRow.id))
        .limit(1);

      if (!deliveryState) {
        return { status: "not_ready", estado: requestRow.estado };
      }
      if (deliveryState.canjeadoEn !== null) {
        return { status: "already_redeemed" };
      }
      if (deliveryState.expiraEn.getTime() <= now.getTime()) {
        await tx
          .update(solicitudesCopiaPdf)
          .set({ estado: "expirada" })
          .where(eq(solicitudesCopiaPdf.id, requestRow.id));
        return { status: "expired" };
      }
      return { status: "invalid_token" };
    }

    await tx
      .update(solicitudesCopiaPdf)
      .set({ estado: "descargada" })
      .where(eq(solicitudesCopiaPdf.id, requestRow.id));

    return {
      status: "redeemed",
      delivery: {
        solicitudId: requestRow.id,
        entregaId: redeemed.entregaId,
        rutaTemporal: redeemed.rutaTemporal,
        nombreDescarga: requestRow.nombreDescarga,
        tituloVisible: requestRow.tituloVisible,
      },
    };
  });
}
