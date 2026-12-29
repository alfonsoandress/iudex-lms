import { asc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, matriculasBloques } from "@/db/schema/curriculum";
import { autorizacionesAcceso, perfiles } from "@/db/schema/identity";
import type { CuerpoOposicion } from "@/lib/evaluation/scoring";

type Db = DatabaseConnection["db"];

export type EstadoAcceso = "invitado" | "activo" | "revocado";

export interface ManagedStudentItem {
  autorizacionId: string;
  perfilId: string | null;
  email: string;
  nombre: string;
  dni: string | null;
  rol: "alumno" | "profesor";
  cuerpoOposicion: CuerpoOposicion;
  estado: EstadoAcceso;
  politicaAceptada: boolean;
  accesoCursosRestringido: boolean;
  enrolledBloqueIds: string[];
  creadoEn: Date;
}

export interface CourseBloqueOption {
  id: string;
  slug: string;
  tituloVisible: string;
}

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

export async function listAllCourseBloques(
  db: Db,
  actor: ActorContext,
): Promise<CourseBloqueOption[]> {
  assertTeacher(actor);
  return db
    .select({
      id: bloques.id,
      slug: bloques.slug,
      tituloVisible: bloques.tituloVisible,
    })
    .from(bloques)
    .orderBy(asc(bloques.orden));
}

/**
 * Lists all whitelisted accounts joined with their provisioned profile state
 * and course/bloque enrollments.
 */
export async function listWhitelistAndStudents(
  db: Db,
  actor: ActorContext,
): Promise<ManagedStudentItem[]> {
  assertTeacher(actor);

  const [rows, allEnrollments, allBloques] = await Promise.all([
    db
      .select({
        autorizacionId: autorizacionesAcceso.id,
        perfilId: perfiles.id,
        email: autorizacionesAcceso.email,
        nombrePerfil: perfiles.nombre,
        dniPerfil: perfiles.dni,
        rol: autorizacionesAcceso.rolAsignado,
        cuerpoOposicion: perfiles.cuerpoOposicion,
        estado: autorizacionesAcceso.estado,
        politicaAceptada: perfiles.politicaAceptada,
        accesoCursosRestringido: perfiles.accesoCursosRestringido,
        creadoEn: autorizacionesAcceso.creadoEn,
      })
      .from(autorizacionesAcceso)
      .leftJoin(perfiles, eq(perfiles.email, autorizacionesAcceso.email))
      .orderBy(asc(autorizacionesAcceso.creadoEn)),
    db
      .select({
        perfilId: matriculasBloques.perfilId,
        bloqueId: matriculasBloques.bloqueId,
      })
      .from(matriculasBloques),
    db.select({ id: bloques.id }).from(bloques),
  ]);

  const allBloqueIds = allBloques.map((b) => b.id);
  const enrolledByPerfil = new Map<string, string[]>();
  for (const enr of allEnrollments) {
    const list = enrolledByPerfil.get(enr.perfilId) ?? [];
    list.push(enr.bloqueId);
    enrolledByPerfil.set(enr.perfilId, list);
  }

  return rows.map((row) => {
    const restricted = row.accesoCursosRestringido ?? false;
    const enrolledIds =
      row.perfilId && restricted
        ? (enrolledByPerfil.get(row.perfilId) ?? [])
        : allBloqueIds;

    return {
      autorizacionId: row.autorizacionId,
      perfilId: row.perfilId ?? null,
      email: row.email,
      nombre: row.nombrePerfil ?? row.email,
      dni: row.dniPerfil ?? null,
      rol: row.rol,
      cuerpoOposicion: row.cuerpoOposicion ?? "auxilio_judicial",
      estado: row.estado,
      politicaAceptada: row.politicaAceptada ?? false,
      accesoCursosRestringido: restricted,
      enrolledBloqueIds: enrolledIds,
      creadoEn: row.creadoEn,
    };
  });
}

/**
 * Invites a new student (or updates an existing whitelist entry & profile) in PostgreSQL.
 */
export async function inviteOrUpdateStudent(
  db: Db,
  actor: ActorContext,
  input: {
    email: string;
    nombre: string;
    dni?: string | null;
    rol?: "alumno" | "profesor";
    cuerpoOposicion?: CuerpoOposicion;
  },
): Promise<{ autorizacionId: string; email: string }> {
  assertTeacher(actor);

  const email = input.email.trim().toLowerCase();
  const nombre = input.nombre.trim();
  const dni = input.dni?.trim() ? input.dni.trim().toUpperCase() : null;
  const rol = input.rol ?? "alumno";
  const cuerpoOposicion: CuerpoOposicion =
    input.cuerpoOposicion ?? "auxilio_judicial";

  return db.transaction(async (tx) => {
    const [upserted] = await tx
      .insert(autorizacionesAcceso)
      .values({
        email,
        rolAsignado: rol,
        estado: "invitado",
      })
      .onConflictDoUpdate({
        target: autorizacionesAcceso.email,
        set: {
          rolAsignado: rol,
          actualizadoEn: new Date(),
        },
      })
      .returning({
        id: autorizacionesAcceso.id,
        email: autorizacionesAcceso.email,
      });

    await tx
      .insert(perfiles)
      .values({
        email,
        nombre,
        dni,
        rol,
        cuerpoOposicion,
        activo: true,
        politicaAceptada: false,
      })
      .onConflictDoUpdate({
        target: perfiles.email,
        set: {
          nombre,
          dni,
          cuerpoOposicion,
          actualizadoEn: new Date(),
        },
      });

    if (!upserted) {
      throw new Error("Failed to upsert whitelist entry");
    }

    return { autorizacionId: upserted.id, email: upserted.email };
  });
}

/**
 * Activates or revokes a whitelisted account, syncing both autorizaciones_acceso
 * and perfiles.activo atomically.
 */
export async function setStudentAccessState(
  db: Db,
  actor: ActorContext,
  params: { autorizacionId: string; estado: EstadoAcceso },
): Promise<{ updated: boolean }> {
  assertTeacher(actor);

  return db.transaction(async (tx) => {
    const [authRow] = await tx
      .update(autorizacionesAcceso)
      .set({
        estado: params.estado,
        actualizadoEn: new Date(),
      })
      .where(eq(autorizacionesAcceso.id, params.autorizacionId))
      .returning({ email: autorizacionesAcceso.email });

    if (!authRow) {
      return { updated: false };
    }

    await tx
      .update(perfiles)
      .set({
        activo: params.estado !== "revocado",
        actualizadoEn: new Date(),
      })
      .where(eq(perfiles.email, authRow.email));

    return { updated: true };
  });
}

/**
 * Updates the civil-service opposition body (Auxilio Judicial vs Tramitación Procesal)
 * for a whitelisted student so exam scoring applies the exact official rules.
 */
export async function setStudentCuerpoOposicion(
  db: Db,
  actor: ActorContext,
  params: { autorizacionId: string; cuerpoOposicion: CuerpoOposicion },
): Promise<{ updated: boolean }> {
  assertTeacher(actor);

  const [authRow] = await db
    .select({ email: autorizacionesAcceso.email })
    .from(autorizacionesAcceso)
    .where(eq(autorizacionesAcceso.id, params.autorizacionId))
    .limit(1);

  if (!authRow) {
    return { updated: false };
  }

  const updated = await db
    .update(perfiles)
    .set({
      cuerpoOposicion: params.cuerpoOposicion,
      actualizadoEn: new Date(),
    })
    .where(eq(perfiles.email, authRow.email))
    .returning({ id: perfiles.id });

  return { updated: updated.length > 0 };
}
