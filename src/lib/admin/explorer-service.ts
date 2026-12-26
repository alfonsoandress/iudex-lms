import { asc, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import {
  bloques,
  materiales,
  subtemas,
  temas,
} from "@/db/schema/curriculum";

type Db = DatabaseConnection["db"];

export interface ExplorerFileNode {
  id: string;
  tipo: "pdf" | "video_hls" | "esquema";
  tituloVisible: string;
  nombreDescarga: string;
  visible: boolean;
  estadoVisibilidad: "borrador" | "programado" | "publicado" | "bloqueado";
}

export interface ExplorerSubtemaNode {
  id: string;
  tituloVisible: string;
  archivos: ExplorerFileNode[];
}

export interface ExplorerTemaNode {
  id: string;
  numeroTema: number | null;
  tituloVisible: string;
  subtemas: ExplorerSubtemaNode[];
}

export interface ExplorerBloqueNode {
  id: string;
  tituloVisible: string;
  temas: ExplorerTemaNode[];
}

/**
 * Returns the full file-explorer tree (Bloque -> Tema -> Carpeta/Subtema -> Archivo)
 * for teachers, showing all uploaded files regardless of visibility state so the
 * teacher can toggle student access on or off instantaneously.
 */
export async function getTeacherFileExplorerTree(
  db: Db,
  actor: ActorContext,
): Promise<ExplorerBloqueNode[]> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const [allBloques, allTemas, allSubtemas, allMateriales] = await Promise.all([
    db.select().from(bloques).orderBy(asc(bloques.orden)),
    db.select().from(temas).orderBy(asc(temas.orden)),
    db.select().from(subtemas).orderBy(asc(subtemas.orden)),
    db.select().from(materiales).orderBy(asc(materiales.creadoEn)),
  ]);

  const filesBySubtema = new Map<string, ExplorerFileNode[]>();
  for (const m of allMateriales) {
    const list = filesBySubtema.get(m.subtemaId) ?? [];
    list.push({
      id: m.id,
      tipo: m.tipo,
      tituloVisible: m.tituloVisible,
      nombreDescarga: m.nombreDescarga,
      visible: m.estadoVisibilidad === "publicado",
      estadoVisibilidad: m.estadoVisibilidad,
    });
    filesBySubtema.set(m.subtemaId, list);
  }

  const subtemasByTema = new Map<string, ExplorerSubtemaNode[]>();
  for (const st of allSubtemas) {
    const list = subtemasByTema.get(st.temaId) ?? [];
    list.push({
      id: st.id,
      tituloVisible: st.tituloVisible,
      archivos: filesBySubtema.get(st.id) ?? [],
    });
    subtemasByTema.set(st.temaId, list);
  }

  const temasByBloque = new Map<string, ExplorerTemaNode[]>();
  for (const t of allTemas) {
    const list = temasByBloque.get(t.bloqueId) ?? [];
    list.push({
      id: t.id,
      numeroTema: t.numeroTema,
      tituloVisible: t.tituloVisible,
      subtemas: subtemasByTema.get(t.id) ?? [],
    });
    temasByBloque.set(t.bloqueId, list);
  }

  return allBloques.map((b) => ({
    id: b.id,
    tituloVisible: b.tituloVisible,
    temas: temasByBloque.get(b.id) ?? [],
  }));
}

/**
 * Toggles visibility (publicado vs bloqueado) for one or more materials in a
 * single atomic update. Publishing clears future fechaPublicacion so students
 * see the file immediately.
 */
export async function setMaterialsVisibilityBatch(
  db: Db,
  actor: ActorContext,
  params: { materialIds: string[]; visible: boolean },
): Promise<{ updatedCount: number }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  if (params.materialIds.length === 0) {
    return { updatedCount: 0 };
  }

  const now = new Date();
  const updated = await db
    .update(materiales)
    .set({
      estadoVisibilidad: params.visible ? "publicado" : "bloqueado",
      fechaPublicacion: params.visible ? now : null,
      actualizadoEn: now,
    })
    .where(inArray(materiales.id, params.materialIds))
    .returning({ id: materiales.id });

  return { updatedCount: updated.length };
}
