import { desc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "../client";
import { mensajesTutoria } from "../schema/operations";
import {
  assertAuthorizedActor,
  AuthorizationError,
  type ActorContext,
} from "./types";

type Db = DatabaseConnection["db"];

/**
 * Lists tutoring messages for a specific student's asymmetric thread.
 * Students are strictly blocked from reading another student's conversation.
 */
export async function listTutoringMessagesForActor(
  db: Db,
  actor: ActorContext,
  targetAlumnoId: string,
  limit: number = 50,
) {
  assertAuthorizedActor(actor);

  if (actor.rol === "alumno" && actor.perfilId !== targetAlumnoId) {
    throw new AuthorizationError(
      "FORBIDDEN_RESOURCE",
      "Students can only access their own tutoring conversation",
    );
  }

  const safeLimit = Math.min(Math.max(limit, 1), 100);

  return db
    .select()
    .from(mensajesTutoria)
    .where(eq(mensajesTutoria.alumnoId, targetAlumnoId))
    .orderBy(desc(mensajesTutoria.creadoEn), desc(mensajesTutoria.id))
    .limit(safeLimit);
}
