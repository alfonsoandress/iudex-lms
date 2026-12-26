import { eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import {
  autorizacionesAcceso,
  eventosAuditoria,
  perfiles,
} from "@/db/schema/identity";
import { createEphemeralStudySession } from "./session-service";

type Db = DatabaseConnection["db"];

export interface WhitelistLoginInput {
  email: string;
  displayName: string | null;
  ipHash: string;
  uaHash: string;
  now?: Date;
}

export type WhitelistLoginResult =
  | {
      authorized: true;
      sessionId: string;
      rawToken: string;
      perfilId: string;
      rol: "alumno" | "profesor";
      destination: "/aula" | "/profesor";
    }
  | {
      authorized: false;
    };

/**
 * Authorizes an authenticated Google identity strictly against autorizaciones_acceso.
 * Unregistered or revoked accounts are denied without revealing account existence.
 */
export async function authorizeWhitelistedLogin(
  db: Db,
  input: WhitelistLoginInput,
): Promise<WhitelistLoginResult> {
  const now = input.now ?? new Date();
  const normalizedEmail = input.email.trim().toLowerCase();

  const [entry] = await db
    .select()
    .from(autorizacionesAcceso)
    .where(eq(autorizacionesAcceso.email, normalizedEmail))
    .limit(1);

  if (!entry || entry.estado === "revocado") {
    await db.insert(eventosAuditoria).values({
      perfilId: entry?.perfilId ?? null,
      tipoEvento: "auth_denied_whitelist",
      recurso: "/api/auth/google/callback",
      ipHash: input.ipHash,
      uaHash: input.uaHash,
      metadatos: { reason: "not_authorized" },
      creadoEn: now,
    });
    return { authorized: false };
  }

  let perfilId = entry.perfilId;
  let rol: "alumno" | "profesor" = entry.rolAsignado;

  if (perfilId) {
    const [existingProfile] = await db
      .select()
      .from(perfiles)
      .where(eq(perfiles.id, perfilId))
      .limit(1);

    if (!existingProfile || !existingProfile.activo) {
      await db.insert(eventosAuditoria).values({
        perfilId,
        tipoEvento: "auth_denied_inactive_profile",
        recurso: "/api/auth/google/callback",
        ipHash: input.ipHash,
        uaHash: input.uaHash,
        metadatos: { reason: "not_authorized" },
        creadoEn: now,
      });
      return { authorized: false };
    }
    rol = existingProfile.rol;
  } else {
    // First-time login for an invited user: link or provision their profile record.
    const [existingByEmail] = await db
      .select()
      .from(perfiles)
      .where(eq(perfiles.email, normalizedEmail))
      .limit(1);

    if (existingByEmail) {
      if (!existingByEmail.activo) {
        return { authorized: false };
      }
      perfilId = existingByEmail.id;
      rol = existingByEmail.rol;
    } else {
      const [created] = await db
        .insert(perfiles)
        .values({
          email: normalizedEmail,
          nombre: input.displayName?.trim() || normalizedEmail.split("@")[0] || "Alumno",
          rol: entry.rolAsignado,
          activo: true,
          politicaAceptada: false,
        })
        .returning({ id: perfiles.id, rol: perfiles.rol });

      perfilId = created!.id;
      rol = created!.rol;
    }

    await db
      .update(autorizacionesAcceso)
      .set({
        perfilId,
        estado: "activo",
        actualizadoEn: now,
      })
      .where(eq(autorizacionesAcceso.id, entry.id));
  }

  if (entry.estado === "invitado") {
    await db
      .update(autorizacionesAcceso)
      .set({ estado: "activo", actualizadoEn: now })
      .where(eq(autorizacionesAcceso.id, entry.id));
  }

  const session = await createEphemeralStudySession(db, {
    perfilId,
    ipHash: input.ipHash,
    uaHash: input.uaHash,
    now,
  });

  await db.insert(eventosAuditoria).values({
    perfilId,
    tipoEvento: "auth_login_success",
    recurso: "/api/auth/google/callback",
    ipHash: input.ipHash,
    uaHash: input.uaHash,
    metadatos: {
      rol,
      supersededPrevious: session.supersededPrevious,
    },
    creadoEn: now,
  });

  return {
    authorized: true,
    sessionId: session.sessionId,
    rawToken: session.rawToken,
    perfilId,
    rol,
    destination: rol === "profesor" ? "/profesor" : "/aula",
  };
}
