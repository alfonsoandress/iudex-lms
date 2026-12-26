import { asc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { materiales } from "@/db/schema/curriculum";
import { evaluaciones } from "@/db/schema/evaluation";

type Db = DatabaseConnection["db"];

export type VisibilityState =
  | "borrador"
  | "programado"
  | "publicado"
  | "bloqueado";

export interface CalendarItemDto {
  id: string;
  kind: "material" | "evaluacion";
  tipo: string;
  tituloVisible: string;
  estadoVisibilidad: VisibilityState;
  fechaPublicacion: Date | null;
}

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

/**
 * Lists all materials and evaluations for teacher calendar scheduling.
 * Never exposes internal disk paths or allows binary uploads.
 */
export async function listManageableCalendarItems(
  db: Db,
  actor: ActorContext,
): Promise<CalendarItemDto[]> {
  assertTeacher(actor);

  const [matRows, evalRows] = await Promise.all([
    db
      .select({
        id: materiales.id,
        tipo: materiales.tipo,
        tituloVisible: materiales.tituloVisible,
        estadoVisibilidad: materiales.estadoVisibilidad,
        fechaPublicacion: materiales.fechaPublicacion,
      })
      .from(materiales)
      .orderBy(asc(materiales.creadoEn)),
    db
      .select({
        id: evaluaciones.id,
        tipo: evaluaciones.tipo,
        tituloVisible: evaluaciones.tituloVisible,
        estadoVisibilidad: evaluaciones.estadoVisibilidad,
        fechaPublicacion: evaluaciones.fechaPublicacion,
      })
      .from(evaluaciones)
      .orderBy(asc(evaluaciones.creadoEn)),
  ]);

  return [
    ...matRows.map((m) => ({ ...m, kind: "material" as const })),
    ...evalRows.map((e) => ({ ...e, kind: "evaluacion" as const })),
  ];
}

/**
 * Updates visibility state and optional Europe/Madrid publication date.
 */
export async function updateCalendarVisibility(
  db: Db,
  actor: ActorContext,
  params: {
    kind: "material" | "evaluacion";
    id: string;
    estadoVisibilidad: VisibilityState;
    fechaPublicacion: Date | null;
  },
): Promise<{ updated: boolean }> {
  assertTeacher(actor);

  const table = params.kind === "material" ? materiales : evaluaciones;
  const rows = await db
    .update(table)
    .set({
      estadoVisibilidad: params.estadoVisibilidad,
      fechaPublicacion: params.fechaPublicacion,
      actualizadoEn: new Date(),
    })
    .where(eq(table.id, params.id))
    .returning({ id: table.id });

  return { updated: rows.length > 0 };
}
