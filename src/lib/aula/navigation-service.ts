import { asc } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { getAllowedBloqueIdsForStudent } from "@/lib/aula/enrollment-service";
import {
  evaluateCalendarState,
  formatMadridDateTime,
  type CalendarAccessState,
} from "@/lib/calendar/madrid";

type Db = DatabaseConnection["db"];

export interface NavigationMaterial {
  id: string;
  tipo: "pdf" | "video_hls" | "esquema";
  tituloVisible: string;
  nombreDescarga: string;
  duracionSegundos: number | null;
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

  const [allBloques, allTemas, allSubtemas, allMateriales, allowedBloques] =
    await Promise.all([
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
      isTeacher
        ? Promise.resolve(null)
        : getAllowedBloqueIdsForStudent(db, actor.perfilId),
    ]);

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
