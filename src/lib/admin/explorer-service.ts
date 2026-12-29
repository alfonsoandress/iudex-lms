import { asc, count, inArray, isNotNull } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import {
  bloques,
  materiales,
  subtemas,
  temas,
} from "@/db/schema/curriculum";
import { evaluaciones, preguntas } from "@/db/schema/evaluation";
import { mazosTarjetas, tarjetasDinamicas } from "@/db/schema/flashcards";

type Db = DatabaseConnection["db"];

export interface ExplorerFileNode {
  id: string;
  mazoId?: string;
  apartadoNumero?: number | null;
  tipo:
    | "pdf"
    | "video_hls"
    | "esquema"
    | "presentacion"
    | "preguntas_respuestas"
    | "formulario"
    | "tarjetas";
  tituloVisible: string;
  nombreDescarga: string;
  visible: boolean;
  estadoVisibilidad: "borrador" | "programado" | "publicado" | "bloqueado";
  totalPreguntas?: number;
  esCasoPractico?: boolean;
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
 * Returns the full file-explorer tree (Bloque -> Tema -> Carpeta/Subtema -> Archivo/Formulario)
 * for teachers, showing all uploaded materials and interactive tests regardless of visibility
 * state so the teacher can toggle student access on or off instantaneously.
 */
export async function getTeacherFileExplorerTree(
  db: Db,
  actor: ActorContext,
): Promise<ExplorerBloqueNode[]> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const [
    allBloques,
    allTemas,
    allSubtemas,
    allMateriales,
    allEvaluaciones,
    questionCounts,
    allMazos,
    cardCounts,
  ] = await Promise.all([
    db.select().from(bloques).orderBy(asc(bloques.orden)),
    db.select().from(temas).orderBy(asc(temas.orden)),
    db.select().from(subtemas).orderBy(asc(subtemas.orden)),
    db.select().from(materiales).orderBy(asc(materiales.creadoEn)),
    db
      .select({
        id: evaluaciones.id,
        subtemaId: evaluaciones.subtemaId,
        tipo: evaluaciones.tipo,
        tituloVisible: evaluaciones.tituloVisible,
        estadoVisibilidad: evaluaciones.estadoVisibilidad,
      })
      .from(evaluaciones)
      .where(isNotNull(evaluaciones.subtemaId))
      .orderBy(asc(evaluaciones.creadoEn)),
    db
      .select({
        evaluacionId: preguntas.evaluacionId,
        total: count(preguntas.id),
      })
      .from(preguntas)
      .groupBy(preguntas.evaluacionId),
    db
      .select({
        id: mazosTarjetas.id,
        subtemaId: mazosTarjetas.subtemaId,
        tituloVisible: mazosTarjetas.tituloVisible,
        estadoVisibilidad: mazosTarjetas.estadoVisibilidad,
      })
      .from(mazosTarjetas)
      .where(isNotNull(mazosTarjetas.subtemaId))
      .orderBy(asc(mazosTarjetas.creadoEn)),
    db
      .select({
        mazoId: tarjetasDinamicas.mazoId,
        apartadoNumero: tarjetasDinamicas.apartadoNumero,
        apartadoTitulo: tarjetasDinamicas.apartadoTitulo,
        total: count(tarjetasDinamicas.id),
      })
      .from(tarjetasDinamicas)
      .groupBy(
        tarjetasDinamicas.mazoId,
        tarjetasDinamicas.apartadoNumero,
        tarjetasDinamicas.apartadoTitulo,
      )
      .orderBy(asc(tarjetasDinamicas.apartadoNumero)),
  ]);

  const questionCountByEval = new Map<string, number>(
    questionCounts.map((row) => [row.evaluacionId, Number(row.total)]),
  );
  const apartadosByMazo = new Map<
    string,
    Array<{ numero: number; titulo: string; total: number }>
  >();
  const cardCountByMazo = new Map<string, number>();
  for (const row of cardCounts) {
    const total = Number(row.total);
    cardCountByMazo.set(
      row.mazoId,
      (cardCountByMazo.get(row.mazoId) ?? 0) + total,
    );
    const list = apartadosByMazo.get(row.mazoId) ?? [];
    const existing = list.find((a) => a.numero === row.apartadoNumero);
    if (existing) {
      existing.total += total;
    } else {
      list.push({
        numero: row.apartadoNumero,
        titulo: row.apartadoTitulo,
        total,
      });
    }
    apartadosByMazo.set(row.mazoId, list);
  }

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

  for (const ev of allEvaluaciones) {
    if (!ev.subtemaId) continue;
    const list = filesBySubtema.get(ev.subtemaId) ?? [];
    list.push({
      id: ev.id,
      tipo: "formulario",
      tituloVisible: ev.tituloVisible,
      nombreDescarga: ev.tituloVisible,
      visible: ev.estadoVisibilidad === "publicado",
      estadoVisibilidad: ev.estadoVisibilidad,
      totalPreguntas: questionCountByEval.get(ev.id) ?? 0,
      esCasoPractico: ev.tipo === "caso_practico",
    });
    filesBySubtema.set(ev.subtemaId, list);
  }

  for (const mazo of allMazos) {
    if (!mazo.subtemaId) continue;
    const list = filesBySubtema.get(mazo.subtemaId) ?? [];
    const visible = mazo.estadoVisibilidad === "publicado";
    const apartados = apartadosByMazo.get(mazo.id) ?? [];

    for (const ap of apartados) {
      const titulo = `Tarjetas - Apartado ${ap.numero}. ${ap.titulo}`;
      list.push({
        id: `${mazo.id}:ap:${ap.numero}`,
        mazoId: mazo.id,
        apartadoNumero: ap.numero,
        tipo: "tarjetas",
        tituloVisible: titulo,
        nombreDescarga: titulo,
        visible,
        estadoVisibilidad: mazo.estadoVisibilidad,
        totalPreguntas: ap.total,
      });
    }

    const fullTitle = "Tarjetas - Tema Completo";
    list.push({
      id: `${mazo.id}:full`,
      mazoId: mazo.id,
      apartadoNumero: null,
      tipo: "tarjetas",
      tituloVisible: fullTitle,
      nombreDescarga: `${mazo.tituloVisible} - Tema Completo`,
      visible,
      estadoVisibilidad: mazo.estadoVisibilidad,
      totalPreguntas: cardCountByMazo.get(mazo.id) ?? 0,
    });

    filesBySubtema.set(mazo.subtemaId, list);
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
 * Toggles visibility (publicado vs bloqueado) for one or more materials and/or
 * interactive evaluations in an atomic batch update.
 */
export async function setMaterialsVisibilityBatch(
  db: Db,
  actor: ActorContext,
  params: {
    materialIds?: string[];
    evaluacionIds?: string[];
    mazoIds?: string[];
    visible: boolean;
  },
): Promise<{ updatedCount: number }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const materialIds = params.materialIds ?? [];
  const evaluacionIds = params.evaluacionIds ?? [];
  const mazoIds = params.mazoIds ?? [];

  if (
    materialIds.length === 0 &&
    evaluacionIds.length === 0 &&
    mazoIds.length === 0
  ) {
    return { updatedCount: 0 };
  }

  const now = new Date();
  let updatedCount = 0;

  if (materialIds.length > 0) {
    const updatedMats = await db
      .update(materiales)
      .set({
        estadoVisibilidad: params.visible ? "publicado" : "bloqueado",
        fechaPublicacion: params.visible ? now : null,
        actualizadoEn: now,
      })
      .where(inArray(materiales.id, materialIds))
      .returning({ id: materiales.id });
    updatedCount += updatedMats.length;
  }

  if (evaluacionIds.length > 0) {
    const updatedEvals = await db
      .update(evaluaciones)
      .set({
        estadoVisibilidad: params.visible ? "publicado" : "bloqueado",
        fechaPublicacion: params.visible ? now : null,
        actualizadoEn: now,
      })
      .where(inArray(evaluaciones.id, evaluacionIds))
      .returning({ id: evaluaciones.id });
    updatedCount += updatedEvals.length;
  }

  if (mazoIds.length > 0) {
    const updatedMazos = await db
      .update(mazosTarjetas)
      .set({
        estadoVisibilidad: params.visible ? "publicado" : "bloqueado",
        fechaPublicacion: params.visible ? now : null,
        actualizadoEn: now,
      })
      .where(inArray(mazosTarjetas.id, mazoIds))
      .returning({ id: mazosTarjetas.id });
    updatedCount += updatedMazos.length;
  }

  return { updatedCount };
}
