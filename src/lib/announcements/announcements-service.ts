import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { perfiles } from "@/db/schema/identity";
import { archivosAviso, avisosTablon } from "@/db/schema/operations";
import type { TipoArchivoAviso } from "./file-storage";
import {
  extractInlineImageIdsFromHtml,
  hasMeaningfulAnnouncementContent,
  sanitizeAnnouncementHtml,
} from "./html-sanitizer";

type Db = DatabaseConnection["db"];

export interface AnnouncementAttachmentItem {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  url: string;
  creadoEn: Date;
}

export interface AnnouncementItem {
  id: string;
  titulo: string;
  contenidoHtml: string;
  autorId: string;
  autorNombre: string;
  creadoEn: Date;
  actualizadoEn: Date;
  editado: boolean;
  adjuntos: AnnouncementAttachmentItem[];
}

export interface UploadedAnnouncementFileRecord {
  id: string;
  tipoUso: TipoArchivoAviso;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  url: string;
  creadoEn: Date;
}

export interface AnnouncementFileDeliveryRecord {
  id: string;
  avisoId: string | null;
  subidoPor: string;
  tipoUso: TipoArchivoAviso;
  nombreOriginal: string;
  mimeType: string;
  tamanoBytes: number;
  claveAlmacenamiento: string;
}

export class AnnouncementValidationError extends Error {
  readonly code: "empty_title" | "empty_content";

  constructor(code: "empty_title" | "empty_content", message: string) {
    super(message);
    this.name = "AnnouncementValidationError";
    this.code = code;
  }
}

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

/**
 * Lists all published announcements in reverse chronological order (newest first),
 * including their downloadable attachments. Accessible to both students and teachers.
 */
export async function listAnnouncements(
  db: Db,
  actor: ActorContext,
  options?: { limit?: number },
): Promise<AnnouncementItem[]> {
  assertAuthorizedActor(actor);

  const baseQuery = db
    .select({
      id: avisosTablon.id,
      titulo: avisosTablon.titulo,
      contenidoHtml: avisosTablon.contenidoHtml,
      autorId: avisosTablon.autorId,
      autorNombre: perfiles.nombre,
      creadoEn: avisosTablon.creadoEn,
      actualizadoEn: avisosTablon.actualizadoEn,
    })
    .from(avisosTablon)
    .innerJoin(perfiles, eq(perfiles.id, avisosTablon.autorId))
    .orderBy(desc(avisosTablon.creadoEn));

  const rows =
    options?.limit && options.limit > 0
      ? await baseQuery.limit(options.limit)
      : await baseQuery;

  if (rows.length === 0) return [];

  const avisoIds = rows.map((r) => r.id);
  const fileRows = await db
    .select({
      id: archivosAviso.id,
      avisoId: archivosAviso.avisoId,
      nombreOriginal: archivosAviso.nombreOriginal,
      mimeType: archivosAviso.mimeType,
      tamanoBytes: archivosAviso.tamanoBytes,
      creadoEn: archivosAviso.creadoEn,
    })
    .from(archivosAviso)
    .where(
      and(
        inArray(archivosAviso.avisoId, avisoIds),
        eq(archivosAviso.tipoUso, "adjunto"),
      ),
    )
    .orderBy(asc(archivosAviso.creadoEn));

  const attachmentsByAviso = new Map<string, AnnouncementAttachmentItem[]>();
  for (const f of fileRows) {
    if (!f.avisoId) continue;
    const list = attachmentsByAviso.get(f.avisoId) ?? [];
    list.push({
      id: f.id,
      nombreOriginal: f.nombreOriginal,
      mimeType: f.mimeType,
      tamanoBytes: f.tamanoBytes,
      url: `/api/avisos/archivos/${f.id}`,
      creadoEn: f.creadoEn,
    });
    attachmentsByAviso.set(f.avisoId, list);
  }

  return rows.map((r) => ({
    id: r.id,
    titulo: r.titulo,
    contenidoHtml: r.contenidoHtml,
    autorId: r.autorId,
    autorNombre: r.autorNombre,
    creadoEn: r.creadoEn,
    actualizadoEn: r.actualizadoEn,
    editado: r.actualizadoEn.getTime() - r.creadoEn.getTime() > 2000,
    adjuntos: attachmentsByAviso.get(r.id) ?? [],
  }));
}

export async function getAnnouncementById(
  db: Db,
  actor: ActorContext,
  avisoId: string,
): Promise<AnnouncementItem | null> {
  assertAuthorizedActor(actor);

  const [row] = await db
    .select({
      id: avisosTablon.id,
      titulo: avisosTablon.titulo,
      contenidoHtml: avisosTablon.contenidoHtml,
      autorId: avisosTablon.autorId,
      autorNombre: perfiles.nombre,
      creadoEn: avisosTablon.creadoEn,
      actualizadoEn: avisosTablon.actualizadoEn,
    })
    .from(avisosTablon)
    .innerJoin(perfiles, eq(perfiles.id, avisosTablon.autorId))
    .where(eq(avisosTablon.id, avisoId))
    .limit(1);

  if (!row) return null;

  const fileRows = await db
    .select({
      id: archivosAviso.id,
      nombreOriginal: archivosAviso.nombreOriginal,
      mimeType: archivosAviso.mimeType,
      tamanoBytes: archivosAviso.tamanoBytes,
      creadoEn: archivosAviso.creadoEn,
    })
    .from(archivosAviso)
    .where(
      and(
        eq(archivosAviso.avisoId, row.id),
        eq(archivosAviso.tipoUso, "adjunto"),
      ),
    )
    .orderBy(asc(archivosAviso.creadoEn));

  return {
    id: row.id,
    titulo: row.titulo,
    contenidoHtml: row.contenidoHtml,
    autorId: row.autorId,
    autorNombre: row.autorNombre,
    creadoEn: row.creadoEn,
    actualizadoEn: row.actualizadoEn,
    editado: row.actualizadoEn.getTime() - row.creadoEn.getTime() > 2000,
    adjuntos: fileRows.map((f) => ({
      id: f.id,
      nombreOriginal: f.nombreOriginal,
      mimeType: f.mimeType,
      tamanoBytes: f.tamanoBytes,
      url: `/api/avisos/archivos/${f.id}`,
      creadoEn: f.creadoEn,
    })),
  };
}

/**
 * Registers an uploaded inline image or downloadable attachment in PostgreSQL
 * (teacher-only). Remains unattached (`avisoId = null`) until linked on publish/save.
 */
export async function registerUploadedAnnouncementFile(
  db: Db,
  actor: ActorContext,
  input: {
    tipoUso: TipoArchivoAviso;
    nombreOriginal: string;
    mimeType: string;
    tamanoBytes: number;
    claveAlmacenamiento: string;
  },
): Promise<UploadedAnnouncementFileRecord> {
  assertTeacher(actor);

  const [created] = await db
    .insert(archivosAviso)
    .values({
      avisoId: null,
      subidoPor: actor.perfilId,
      tipoUso: input.tipoUso,
      nombreOriginal: input.nombreOriginal,
      mimeType: input.mimeType,
      tamanoBytes: input.tamanoBytes,
      claveAlmacenamiento: input.claveAlmacenamiento,
    })
    .returning();

  return {
    id: created!.id,
    tipoUso: created!.tipoUso,
    nombreOriginal: created!.nombreOriginal,
    mimeType: created!.mimeType,
    tamanoBytes: created!.tamanoBytes,
    url: `/api/avisos/archivos/${created!.id}`,
    creadoEn: created!.creadoEn,
  };
}

/**
 * Authorizes access to an uploaded announcement file:
 * - Published files (`avisoId != null`) are accessible to any authorized student or teacher.
 * - Draft/unattached files (`avisoId == null`) are only accessible to teachers while composing.
 */
export async function getAnnouncementFileForDelivery(
  db: Db,
  actor: ActorContext,
  archivoId: string,
): Promise<AnnouncementFileDeliveryRecord | null> {
  assertAuthorizedActor(actor);

  const [row] = await db
    .select({
      id: archivosAviso.id,
      avisoId: archivosAviso.avisoId,
      subidoPor: archivosAviso.subidoPor,
      tipoUso: archivosAviso.tipoUso,
      nombreOriginal: archivosAviso.nombreOriginal,
      mimeType: archivosAviso.mimeType,
      tamanoBytes: archivosAviso.tamanoBytes,
      claveAlmacenamiento: archivosAviso.claveAlmacenamiento,
    })
    .from(archivosAviso)
    .where(eq(archivosAviso.id, archivoId))
    .limit(1);

  if (!row) return null;

  if (row.avisoId === null && actor.rol !== "profesor") {
    return null;
  }

  return row;
}

/**
 * Publishes a new announcement (teacher-only), sanitizing HTML and atomically linking
 * both explicit attachments and inline images referenced inside the body.
 */
export async function createAnnouncement(
  db: Db,
  actor: ActorContext,
  input: {
    titulo: string;
    contenidoHtml: string;
    adjuntoIds?: string[];
  },
): Promise<AnnouncementItem> {
  assertTeacher(actor);

  const titulo = input.titulo.trim();
  if (titulo.length === 0) {
    throw new AnnouncementValidationError(
      "empty_title",
      "El título del aviso es obligatorio.",
    );
  }

  const sanitizedHtml = sanitizeAnnouncementHtml(input.contenidoHtml);
  if (!hasMeaningfulAnnouncementContent(sanitizedHtml)) {
    throw new AnnouncementValidationError(
      "empty_content",
      "El contenido del aviso no puede estar vacío.",
    );
  }

  const inlineImageIds = extractInlineImageIdsFromHtml(sanitizedHtml);
  const attachmentIds = [...new Set(input.adjuntoIds ?? [])];

  const createdId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(avisosTablon)
      .values({
        titulo,
        contenidoHtml: sanitizedHtml,
        autorId: actor.perfilId,
      })
      .returning({ id: avisosTablon.id });

    const avisoId = inserted!.id;

    if (attachmentIds.length > 0) {
      await tx
        .update(archivosAviso)
        .set({ avisoId })
        .where(
          and(
            inArray(archivosAviso.id, attachmentIds),
            eq(archivosAviso.tipoUso, "adjunto"),
            isNull(archivosAviso.avisoId),
          ),
        );
    }

    if (inlineImageIds.length > 0) {
      await tx
        .update(archivosAviso)
        .set({ avisoId })
        .where(
          and(
            inArray(archivosAviso.id, inlineImageIds),
            eq(archivosAviso.tipoUso, "imagen_inline"),
            isNull(archivosAviso.avisoId),
          ),
        );
    }

    return avisoId;
  });

  const full = await getAnnouncementById(db, actor, createdId);
  if (!full) {
    throw new Error("Created announcement could not be loaded");
  }
  return full;
}

/**
 * Updates an existing announcement (teacher-only), reconciles attachments & inline images,
 * and returns storage keys of removed files so the caller can clean up disk space.
 */
export async function updateAnnouncement(
  db: Db,
  actor: ActorContext,
  input: {
    avisoId: string;
    titulo: string;
    contenidoHtml: string;
    adjuntoIds?: string[];
  },
): Promise<{
  aviso: AnnouncementItem;
  removedStorageKeys: string[];
} | null> {
  assertTeacher(actor);

  const titulo = input.titulo.trim();
  if (titulo.length === 0) {
    throw new AnnouncementValidationError(
      "empty_title",
      "El título del aviso es obligatorio.",
    );
  }

  const sanitizedHtml = sanitizeAnnouncementHtml(input.contenidoHtml);
  if (!hasMeaningfulAnnouncementContent(sanitizedHtml)) {
    throw new AnnouncementValidationError(
      "empty_content",
      "El contenido del aviso no puede estar vacío.",
    );
  }

  const inlineImageIds = new Set(extractInlineImageIdsFromHtml(sanitizedHtml));
  const keepAttachmentIds = new Set(input.adjuntoIds ?? []);

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: avisosTablon.id })
      .from(avisosTablon)
      .where(eq(avisosTablon.id, input.avisoId))
      .limit(1);

    if (!existing) return null;

    await tx
      .update(avisosTablon)
      .set({
        titulo,
        contenidoHtml: sanitizedHtml,
        actualizadoEn: new Date(),
      })
      .where(eq(avisosTablon.id, input.avisoId));

    const existingFiles = await tx
      .select({
        id: archivosAviso.id,
        tipoUso: archivosAviso.tipoUso,
        claveAlmacenamiento: archivosAviso.claveAlmacenamiento,
      })
      .from(archivosAviso)
      .where(eq(archivosAviso.avisoId, input.avisoId));

    const filesToDelete = existingFiles.filter((f) => {
      if (f.tipoUso === "adjunto") {
        return !keepAttachmentIds.has(f.id);
      }
      return !inlineImageIds.has(f.id.toLowerCase());
    });

    if (filesToDelete.length > 0) {
      await tx
        .delete(archivosAviso)
        .where(
          inArray(
            archivosAviso.id,
            filesToDelete.map((f) => f.id),
          ),
        );
    }

    // Link any newly uploaded attachments or inline images
    const attachList = [...keepAttachmentIds];
    if (attachList.length > 0) {
      await tx
        .update(archivosAviso)
        .set({ avisoId: input.avisoId })
        .where(
          and(
            inArray(archivosAviso.id, attachList),
            eq(archivosAviso.tipoUso, "adjunto"),
            or(
              isNull(archivosAviso.avisoId),
              eq(archivosAviso.avisoId, input.avisoId),
            ),
          ),
        );
    }

    const imgList = [...inlineImageIds];
    if (imgList.length > 0) {
      await tx
        .update(archivosAviso)
        .set({ avisoId: input.avisoId })
        .where(
          and(
            inArray(archivosAviso.id, imgList),
            eq(archivosAviso.tipoUso, "imagen_inline"),
            or(
              isNull(archivosAviso.avisoId),
              eq(archivosAviso.avisoId, input.avisoId),
            ),
          ),
        );
    }

    return {
      removedStorageKeys: filesToDelete.map((f) => f.claveAlmacenamiento),
    };
  });

  if (!txResult) return null;

  const aviso = await getAnnouncementById(db, actor, input.avisoId);
  if (!aviso) return null;

  return {
    aviso,
    removedStorageKeys: txResult.removedStorageKeys,
  };
}

/**
 * Deletes an announcement (teacher-only) and returns storage keys of all attached
 * files/images so the caller can remove them from disk.
 */
export async function deleteAnnouncement(
  db: Db,
  actor: ActorContext,
  avisoId: string,
): Promise<{ deleted: boolean; removedStorageKeys: string[] }> {
  assertTeacher(actor);

  return db.transaction(async (tx) => {
    const associatedFiles = await tx
      .select({ claveAlmacenamiento: archivosAviso.claveAlmacenamiento })
      .from(archivosAviso)
      .where(eq(archivosAviso.avisoId, avisoId));

    const deletedRows = await tx
      .delete(avisosTablon)
      .where(eq(avisosTablon.id, avisoId))
      .returning({ id: avisosTablon.id });

    if (deletedRows.length === 0) {
      return { deleted: false, removedStorageKeys: [] };
    }

    return {
      deleted: true,
      removedStorageKeys: associatedFiles.map((f) => f.claveAlmacenamiento),
    };
  });
}
