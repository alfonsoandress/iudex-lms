import { and, asc, eq, isNull, lte, or } from "drizzle-orm";
import { canStudentAccessBloque } from "@/lib/aula/enrollment-service";
import type { DatabaseConnection } from "../client";
import { materiales, subtemas, temas } from "../schema/curriculum";
import { assertAuthorizedActor, type ActorContext } from "./types";

type Db = DatabaseConnection["db"];

export interface StudentMaterialSummary {
  id: string;
  subtemaId: string;
  tipo: "pdf" | "video_hls" | "esquema" | "presentacion" | "preguntas_respuestas";
  tituloVisible: string;
  nombreDescarga: string;
  duracionSegundos: number | null;
  fechaPublicacion: Date | null;
}

export interface MaterialDeliveryDescriptor extends StudentMaterialSummary {
  claveAlmacenamiento: string;
}

/**
 * Pure calendar visibility rule evaluated against server time (TIMESTAMPTZ).
 */
export function isMaterialVisibleAt(
  material: {
    estadoVisibilidad: "borrador" | "programado" | "publicado" | "bloqueado";
    fechaPublicacion: Date | null;
  },
  now: Date = new Date(),
): boolean {
  if (material.estadoVisibilidad !== "publicado") {
    return false;
  }
  if (material.fechaPublicacion === null) {
    return true;
  }
  return material.fechaPublicacion.getTime() <= now.getTime();
}

/**
 * Lists materials visible to the actor. Students never see future/unpublished items
 * and never receive internal storage paths (clave_almacenamiento).
 */
export async function listVisibleMaterialsForActor(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<StudentMaterialSummary[]> {
  assertAuthorizedActor(actor);

  const selection = {
    id: materiales.id,
    subtemaId: materiales.subtemaId,
    tipo: materiales.tipo,
    tituloVisible: materiales.tituloVisible,
    nombreDescarga: materiales.nombreDescarga,
    duracionSegundos: materiales.duracionSegundos,
    fechaPublicacion: materiales.fechaPublicacion,
  };

  if (actor.rol === "profesor") {
    return db
      .select(selection)
      .from(materiales)
      .orderBy(asc(materiales.creadoEn));
  }

  return db
    .select(selection)
    .from(materiales)
    .where(
      and(
        eq(materiales.estadoVisibilidad, "publicado"),
        or(
          isNull(materiales.fechaPublicacion),
          lte(materiales.fechaPublicacion, now),
        ),
      ),
    )
    .orderBy(asc(materiales.creadoEn));
}

/**
 * Authorizes delivery of a single material and returns its internal storage key
 * solely for server-side Nginx X-Accel-Redirect headers.
 */
export async function getAuthorizedMaterialForDelivery(
  db: Db,
  actor: ActorContext,
  materialId: string,
  now: Date = new Date(),
): Promise<MaterialDeliveryDescriptor | null> {
  assertAuthorizedActor(actor);

  const [row] = await db
    .select({
      material: materiales,
      bloqueId: temas.bloqueId,
    })
    .from(materiales)
    .innerJoin(subtemas, eq(subtemas.id, materiales.subtemaId))
    .innerJoin(temas, eq(temas.id, subtemas.temaId))
    .where(eq(materiales.id, materialId))
    .limit(1);

  if (!row) {
    return null;
  }

  const { material, bloqueId } = row;

  if (actor.rol === "alumno") {
    if (!isMaterialVisibleAt(material, now)) {
      return null;
    }
    const enrolled = await canStudentAccessBloque(db, actor.perfilId, bloqueId);
    if (!enrolled) {
      return null;
    }
  }

  return {
    id: material.id,
    subtemaId: material.subtemaId,
    tipo: material.tipo,
    tituloVisible: material.tituloVisible,
    nombreDescarga: material.nombreDescarga,
    duracionSegundos: material.duracionSegundos,
    fechaPublicacion: material.fechaPublicacion,
    claveAlmacenamiento: material.claveAlmacenamiento,
  };
}
