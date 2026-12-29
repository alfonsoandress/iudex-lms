import { and, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import { generateOpaqueToken, sha256Hex } from "./crypto";

type Db = DatabaseConnection["db"];

export interface CreateSessionInput {
  perfilId: string;
  ipHash: string;
  uaHash: string;
  dispositivoHash?: string | null;
  now?: Date;
}

export interface CreatedSession {
  sessionId: string;
  rawToken: string;
  supersededPrevious: boolean;
}

export type SessionVerificationResult =
  | {
      status: "valid";
      sessionId: string;
      perfil: {
        id: string;
        email: string;
        nombre: string;
        dni: string | null;
        rol: "alumno" | "profesor";
        cuerpoOposicion: "auxilio_judicial" | "tramitacion_procesal";
        activo: boolean;
        politicaAceptada: boolean;
      };
    }
  | { status: "superseded" | "inactive" | "invalid" };

/**
 * Atomically supersedes any prior active session for the user and opens a fresh ephemeral session.
 * Only the SHA-256 hash of the session token is stored in PostgreSQL.
 */
export async function createEphemeralStudySession(
  db: Db,
  input: CreateSessionInput,
): Promise<CreatedSession> {
  const now = input.now ?? new Date();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);

  return db.transaction(async (tx) => {
    const superseded = await tx
      .update(sesionesEstudio)
      .set({
        estado: "sustituida",
        finEfectivoEn: now,
      })
      .where(
        and(
          eq(sesionesEstudio.perfilId, input.perfilId),
          eq(sesionesEstudio.estado, "activa"),
        ),
      )
      .returning({ id: sesionesEstudio.id });

    const [created] = await tx
      .insert(sesionesEstudio)
      .values({
        perfilId: input.perfilId,
        tokenHash,
        estado: "activa",
        inicioEn: now,
        ultimoLatidoEn: now,
        ipHash: input.ipHash,
        uaHash: input.uaHash,
        dispositivoHash: input.dispositivoHash ?? null,
      })
      .returning({ id: sesionesEstudio.id });

    return {
      sessionId: created!.id,
      rawToken,
      supersededPrevious: superseded.length > 0,
    };
  });
}

/**
 * Verifies an ephemeral session cookie token against PostgreSQL.
 */
export async function verifyActiveSession(
  db: Db,
  rawToken: string | undefined,
): Promise<SessionVerificationResult> {
  if (!rawToken || rawToken.length < 16) {
    return { status: "invalid" };
  }

  const tokenHash = sha256Hex(rawToken);

  const [row] = await db
    .select({
      sessionId: sesionesEstudio.id,
      estado: sesionesEstudio.estado,
      perfilId: perfiles.id,
      email: perfiles.email,
      nombre: perfiles.nombre,
      dni: perfiles.dni,
      rol: perfiles.rol,
      cuerpoOposicion: perfiles.cuerpoOposicion,
      activo: perfiles.activo,
      politicaAceptada: perfiles.politicaAceptada,
    })
    .from(sesionesEstudio)
    .innerJoin(perfiles, eq(sesionesEstudio.perfilId, perfiles.id))
    .where(eq(sesionesEstudio.tokenHash, tokenHash))
    .limit(1);

  if (!row) {
    return { status: "invalid" };
  }

  if (row.estado === "sustituida") {
    return { status: "superseded" };
  }

  if (row.estado === "inactiva") {
    return { status: "inactive" };
  }

  if (row.estado !== "activa" || !row.activo) {
    return { status: "invalid" };
  }

  return {
    status: "valid",
    sessionId: row.sessionId,
    perfil: {
      id: row.perfilId,
      email: row.email,
      nombre: row.nombre,
      dni: row.dni,
      rol: row.rol,
      cuerpoOposicion: row.cuerpoOposicion,
      activo: row.activo,
      politicaAceptada: row.politicaAceptada,
    },
  };
}

/**
 * Cleanly closes an active study session on user logout.
 */
export async function revokeSessionByToken(
  db: Db,
  rawToken: string | undefined,
  now: Date = new Date(),
): Promise<boolean> {
  if (!rawToken) {
    return false;
  }
  const tokenHash = sha256Hex(rawToken);
  const updated = await db
    .update(sesionesEstudio)
    .set({ estado: "cerrada", finEfectivoEn: now })
    .where(
      and(
        eq(sesionesEstudio.tokenHash, tokenHash),
        eq(sesionesEstudio.estado, "activa"),
      ),
    )
    .returning({ id: sesionesEstudio.id });

  return updated.length > 0;
}
