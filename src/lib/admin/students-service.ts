import { asc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { autorizacionesAcceso, perfiles } from "@/db/schema/identity";

type Db = DatabaseConnection["db"];

export type EstadoAcceso = "invitado" | "activo" | "revocado";

export interface ManagedStudentItem {
  autorizacionId: string;
  perfilId: string | null;
  email: string;
  nombre: string;
  dni: string | null;
  rol: "alumno" | "profesor";
  estado: EstadoAcceso;
  politicaAceptada: boolean;
  creadoEn: Date;
}

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

/**
 * Lists all whitelisted accounts joined with their provisioned profile state.
 */
export async function listWhitelistAndStudents(
  db: Db,
  actor: ActorContext,
): Promise<ManagedStudentItem[]> {
  assertTeacher(actor);

  const rows = await db
    .select({
      autorizacionId: autorizacionesAcceso.id,
      perfilId: perfiles.id,
      email: autorizacionesAcceso.email,
      nombrePerfil: perfiles.nombre,
      dniPerfil: perfiles.dni,
      rol: autorizacionesAcceso.rolAsignado,
      estado: autorizacionesAcceso.estado,
      politicaAceptada: perfiles.politicaAceptada,
      creadoEn: autorizacionesAcceso.creadoEn,
    })
    .from(autorizacionesAcceso)
    .leftJoin(perfiles, eq(perfiles.email, autorizacionesAcceso.email))
    .orderBy(asc(autorizacionesAcceso.creadoEn));

  return rows.map((row) => ({
    autorizacionId: row.autorizacionId,
    perfilId: row.perfilId ?? null,
    email: row.email,
    nombre: row.nombrePerfil ?? row.email,
    dni: row.dniPerfil ?? null,
    rol: row.rol,
    estado: row.estado,
    politicaAceptada: row.politicaAceptada ?? false,
    creadoEn: row.creadoEn,
  }));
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
  },
): Promise<{ autorizacionId: string; email: string }> {
  assertTeacher(actor);

  const email = input.email.trim().toLowerCase();
  const nombre = input.nombre.trim();
  const dni = input.dni?.trim() ? input.dni.trim().toUpperCase() : null;
  const rol = input.rol ?? "alumno";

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
        activo: true,
        politicaAceptada: false,
      })
      .onConflictDoUpdate({
        target: perfiles.email,
        set: {
          nombre,
          dni,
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
