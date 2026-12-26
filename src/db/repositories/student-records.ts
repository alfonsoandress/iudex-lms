import { desc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "../client";
import { sesionesEvaluacion } from "../schema/evaluation";
import { solicitudesCopiaPdf } from "../schema/operations";
import { assertAuthorizedActor, type ActorContext } from "./types";

type Db = DatabaseConnection["db"];

/**
 * Lists PDF copy requests scoped by role: students see only their own requests.
 */
export async function listPdfRequestsForActor(db: Db, actor: ActorContext) {
  assertAuthorizedActor(actor);

  if (actor.rol === "profesor") {
    return db
      .select()
      .from(solicitudesCopiaPdf)
      .orderBy(desc(solicitudesCopiaPdf.solicitadoEn));
  }

  return db
    .select()
    .from(solicitudesCopiaPdf)
    .where(eq(solicitudesCopiaPdf.alumnoId, actor.perfilId))
    .orderBy(desc(solicitudesCopiaPdf.solicitadoEn));
}

/**
 * Lists evaluation sessions scoped by role: students see only their own attempts.
 */
export async function listEvaluationSessionsForActor(
  db: Db,
  actor: ActorContext,
) {
  assertAuthorizedActor(actor);

  if (actor.rol === "profesor") {
    return db
      .select()
      .from(sesionesEvaluacion)
      .orderBy(desc(sesionesEvaluacion.inicioEn));
  }

  return db
    .select()
    .from(sesionesEvaluacion)
    .where(eq(sesionesEvaluacion.perfilId, actor.perfilId))
    .orderBy(desc(sesionesEvaluacion.inicioEn));
}
