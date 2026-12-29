import { asc, count, isNotNull } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { evaluaciones, preguntas } from "@/db/schema/evaluation";
import { mazosTarjetas, tarjetasDinamicas } from "@/db/schema/flashcards";
import { getAllowedBloqueIdsForStudent } from "@/lib/aula/enrollment-service";
import {
  evaluateCalendarState,
  formatMadridDateTime,
  type CalendarAccessState,
} from "@/lib/calendar/madrid";

type Db = DatabaseConnection["db"];

export interface NavigationMaterial {
  id: string;
  tipo: "pdf" | "video_hls" | "esquema" | "presentacion" | "preguntas_respuestas";
  tituloVisible: string;
  nombreDescarga: string;
  duracionSegundos: number | null;
  estadoAcceso: CalendarAccessState;
  fechaPublicacionIso: string | null;
  fechaPublicacionMadrid: string | null;
}

export interface NavigationEvaluacion {
  id: string;
  tituloVisible: string;
  esCasoPractico: boolean;
  totalPreguntas: number;
  estadoAcceso: CalendarAccessState;
  fechaPublicacionIso: string | null;
  fechaPublicacionMadrid: string | null;
}

export interface NavigationMazoTarjetas {
  id: string;
  tituloVisible: string;
  totalTarjetas: number;
  apartados: Array<{
    numero: number;
    titulo: string;
    totalTarjetas: number;
  }>;
  estadoAcceso: CalendarAccessState;
  fechaPublicacionIso: string | null;
  fechaPublicacionMadrid: string | null;
}

export interface NavigationSubtema {
  id: string;
  slug: string;
  tituloVisible: string;
  orden: number;
  materiales: NavigationMaterial[];
  evaluaciones: NavigationEvaluacion[];
  mazosTarjetas: NavigationMazoTarjetas[];
}

export interface NavigationTema {
  id: string;
  slug: string;
  numeroTema: number | null;
  tituloVisible: string;
  orden: number;
  subtemas: NavigationSubtema[];
}

export interface NavigationBloque {
  id: string;
  slug: string;
  tituloVisible: string;
  descripcion: string | null;
  orden: number;
  temas: NavigationTema[];
}

/**
 * Returns the authorized hierarchical curriculum tree without ever leaking internal
 * storage keys (clave_almacenamiento) or hidden draft/blocked resources to students.
 */
export async function getAuthorizedNavigationTree(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<NavigationBloque[]> {
  assertAuthorizedActor(actor);
  const isTeacher = actor.rol === "profesor";

  const [
    allBloques,
    allTemas,
    allSubtemas,
    allMateriales,
    allEvaluaciones,
    questionCounts,
    allMazos,
    cardCounts,
    allowedBloques,
  ] = await Promise.all([
    db.select().from(bloques).orderBy(asc(bloques.orden)),
    db.select().from(temas).orderBy(asc(temas.orden)),
    db.select().from(subtemas).orderBy(asc(subtemas.orden)),
    db
      .select({
        id: materiales.id,
        subtemaId: materiales.subtemaId,
        tipo: materiales.tipo,
        tituloVisible: materiales.tituloVisible,
        nombreDescarga: materiales.nombreDescarga,
        duracionSegundos: materiales.duracionSegundos,
        estadoVisibilidad: materiales.estadoVisibilidad,
        fechaPublicacion: materiales.fechaPublicacion,
      })
      .from(materiales)
      .orderBy(asc(materiales.creadoEn)),
    db
      .select({
        id: evaluaciones.id,
        subtemaId: evaluaciones.subtemaId,
        tipo: evaluaciones.tipo,
        tituloVisible: evaluaciones.tituloVisible,
        estadoVisibilidad: evaluaciones.estadoVisibilidad,
        fechaPublicacion: evaluaciones.fechaPublicacion,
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
        fechaPublicacion: mazosTarjetas.fechaPublicacion,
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
    isTeacher
      ? Promise.resolve(null)
      : getAllowedBloqueIdsForStudent(db, actor.perfilId),
  ]);

  const questionCountByEval = new Map<string, number>(
    questionCounts.map((row) => [row.evaluacionId, Number(row.total)]),
  );
  const apartadosByMazo = new Map<
    string,
    Array<{ numero: number; titulo: string; totalTarjetas: number }>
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
      existing.totalTarjetas += total;
    } else {
      list.push({
        numero: row.apartadoNumero,
        titulo: row.apartadoTitulo,
        totalTarjetas: total,
      });
    }
    apartadosByMazo.set(row.mazoId, list);
  }

  const materialesBySubtema = new Map<string, NavigationMaterial[]>();
  for (const mat of allMateriales) {
    const accessState = evaluateCalendarState(mat, now);
    if (!isTeacher && accessState === "oculto") {
      continue;
    }

    const list = materialesBySubtema.get(mat.subtemaId) ?? [];
    list.push({
      id: mat.id,
      tipo: mat.tipo,
      tituloVisible: mat.tituloVisible,
      nombreDescarga: mat.nombreDescarga,
      duracionSegundos: mat.duracionSegundos,
      estadoAcceso: accessState,
      fechaPublicacionIso: mat.fechaPublicacion?.toISOString() ?? null,
      fechaPublicacionMadrid: mat.fechaPublicacion
        ? formatMadridDateTime(mat.fechaPublicacion)
        : null,
    });
    materialesBySubtema.set(mat.subtemaId, list);
  }

  const evaluacionesBySubtema = new Map<string, NavigationEvaluacion[]>();
  for (const ev of allEvaluaciones) {
    if (!ev.subtemaId) continue;
    const accessState = evaluateCalendarState(ev, now);
    if (!isTeacher && accessState === "oculto") {
      continue;
    }

    const list = evaluacionesBySubtema.get(ev.subtemaId) ?? [];
    list.push({
      id: ev.id,
      tituloVisible: ev.tituloVisible,
      esCasoPractico: ev.tipo === "caso_practico",
      totalPreguntas: questionCountByEval.get(ev.id) ?? 0,
      estadoAcceso: accessState,
      fechaPublicacionIso: ev.fechaPublicacion?.toISOString() ?? null,
      fechaPublicacionMadrid: ev.fechaPublicacion
        ? formatMadridDateTime(ev.fechaPublicacion)
        : null,
    });
    evaluacionesBySubtema.set(ev.subtemaId, list);
  }

  const mazosBySubtema = new Map<string, NavigationMazoTarjetas[]>();
  for (const mazo of allMazos) {
    if (!mazo.subtemaId) continue;
    const accessState = evaluateCalendarState(mazo, now);
    if (!isTeacher && accessState === "oculto") {
      continue;
    }
    const list = mazosBySubtema.get(mazo.subtemaId) ?? [];
    list.push({
      id: mazo.id,
      tituloVisible: mazo.tituloVisible,
      totalTarjetas: cardCountByMazo.get(mazo.id) ?? 0,
      apartados: apartadosByMazo.get(mazo.id) ?? [],
      estadoAcceso: accessState,
      fechaPublicacionIso: mazo.fechaPublicacion?.toISOString() ?? null,
      fechaPublicacionMadrid: mazo.fechaPublicacion
        ? formatMadridDateTime(mazo.fechaPublicacion)
        : null,
    });
    mazosBySubtema.set(mazo.subtemaId, list);
  }

  const subtemasByTema = new Map<string, NavigationSubtema[]>();
  for (const sub of allSubtemas) {
    if (
      !isTeacher &&
      (sub.estadoVisibilidad === "borrador" ||
        sub.estadoVisibilidad === "bloqueado")
    ) {
      continue;
    }
    const list = subtemasByTema.get(sub.temaId) ?? [];
    list.push({
      id: sub.id,
      slug: sub.slug,
      tituloVisible: sub.tituloVisible,
      orden: sub.orden,
      materiales: materialesBySubtema.get(sub.id) ?? [],
      evaluaciones: evaluacionesBySubtema.get(sub.id) ?? [],
      mazosTarjetas: mazosBySubtema.get(sub.id) ?? [],
    });
    subtemasByTema.set(sub.temaId, list);
  }

  const temasByBloque = new Map<string, NavigationTema[]>();
  for (const tema of allTemas) {
    if (
      !isTeacher &&
      (tema.estadoVisibilidad === "borrador" ||
        tema.estadoVisibilidad === "bloqueado")
    ) {
      continue;
    }
    const list = temasByBloque.get(tema.bloqueId) ?? [];
    list.push({
      id: tema.id,
      slug: tema.slug,
      numeroTema: tema.numeroTema,
      tituloVisible: tema.tituloVisible,
      orden: tema.orden,
      subtemas: subtemasByTema.get(tema.id) ?? [],
    });
    temasByBloque.set(tema.bloqueId, list);
  }

  const visibleBloques =
    allowedBloques === null
      ? allBloques
      : allBloques.filter((b) => allowedBloques.has(b.id));

  return visibleBloques.map((bloque) => ({
    id: bloque.id,
    slug: bloque.slug,
    tituloVisible: bloque.tituloVisible,
    descripcion: bloque.descripcion,
    orden: bloque.orden,
    temas: temasByBloque.get(bloque.id) ?? [],
  }));
}
