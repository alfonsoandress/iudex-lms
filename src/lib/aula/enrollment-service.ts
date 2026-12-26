import { eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { matriculasBloques } from "@/db/schema/curriculum";
import { perfiles } from "@/db/schema/identity";

type Db = DatabaseConnection["db"];

/**
 * Returns the explicit set of enrolled bloqueIds for a student when course-level
 * enrollment restrictions are enabled, or null if the student is unrestricted.
 */
export async function getAllowedBloqueIdsForStudent(
  db: Db,
  perfilId: string,
): Promise<Set<string> | null> {
  const [profile] = await db
    .select({ restricted: perfiles.accesoCursosRestringido })
    .from(perfiles)
    .where(eq(perfiles.id, perfilId))
    .limit(1);

  if (!profile || !profile.restricted) {
    return null;
  }

  const rows = await db
    .select({ bloqueId: matriculasBloques.bloqueId })
    .from(matriculasBloques)
    .where(eq(matriculasBloques.perfilId, perfilId));

  return new Set(rows.map((r) => r.bloqueId));
}

/**
 * Verifies whether a student is authorized to access a specific course/bloque.
 */
export async function canStudentAccessBloque(
  db: Db,
  perfilId: string,
  bloqueId: string,
): Promise<boolean> {
  const allowed = await getAllowedBloqueIdsForStudent(db, perfilId);
  if (allowed === null) {
    return true;
  }
  return allowed.has(bloqueId);
}

/**
 * Transactionally replaces a student's course/bloque enrollments and activates
 * strict course-level enforcement for that student (Moodle-style enrollment).
 */
export async function setStudentCourseEnrollments(
  db: Db,
  actor: ActorContext,
  params: { perfilId: string; bloqueIds: string[] },
): Promise<{ enrolledCount: number }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required to manage course enrollments");
  }

  const uniqueIds = [...new Set(params.bloqueIds)];

  return db.transaction(async (tx) => {
    await tx
      .update(perfiles)
      .set({
        accesoCursosRestringido: true,
        actualizadoEn: new Date(),
      })
      .where(eq(perfiles.id, params.perfilId));

    await tx
      .delete(matriculasBloques)
      .where(eq(matriculasBloques.perfilId, params.perfilId));

    if (uniqueIds.length > 0) {
      await tx.insert(matriculasBloques).values(
        uniqueIds.map((bloqueId) => ({
          perfilId: params.perfilId,
          bloqueId,
        })),
      );
    }

    return { enrolledCount: uniqueIds.length };
  });
}
