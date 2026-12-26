import { and, eq, lt, sql } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { sesionesEstudio } from "@/db/schema/identity";
import { sha256Hex } from "@/lib/auth/crypto";

type Db = DatabaseConnection["db"];

export const HEARTBEAT_INTERVAL_MS = 60_000;
export const SESSION_INACTIVITY_TIMEOUT_MS = 3 * 60_000;

export type HeartbeatResult =
  | { ok: true; sessionId: string; ultimoLatidoEn: Date }
  | {
      ok: false;
      reason: "invalid" | "session_superseded" | "session_inactive";
    };

/**
 * Updates ultimo_latido_en for an active session, returning session_superseded if
 * a newer login replaced it or session_inactive if the 3-minute window elapsed.
 */
export async function recordSessionHeartbeat(
  db: Db,
  input: { rawToken: string | undefined; now?: Date },
): Promise<HeartbeatResult> {
  if (!input.rawToken || input.rawToken.length < 16) {
    return { ok: false, reason: "invalid" };
  }

  const now = input.now ?? new Date();
  const tokenHash = sha256Hex(input.rawToken);

  const [session] = await db
    .select()
    .from(sesionesEstudio)
    .where(eq(sesionesEstudio.tokenHash, tokenHash))
    .limit(1);

  if (!session) {
    return { ok: false, reason: "invalid" };
  }

  if (session.estado === "sustituida") {
    return { ok: false, reason: "session_superseded" };
  }

  if (session.estado === "inactiva") {
    return { ok: false, reason: "session_inactive" };
  }

  if (session.estado !== "activa") {
    return { ok: false, reason: "invalid" };
  }

  if (now.getTime() - session.ultimoLatidoEn.getTime() > SESSION_INACTIVITY_TIMEOUT_MS) {
    await db
      .update(sesionesEstudio)
      .set({
        estado: "inactiva",
        finEfectivoEn: session.ultimoLatidoEn,
      })
      .where(
        and(
          eq(sesionesEstudio.id, session.id),
          eq(sesionesEstudio.estado, "activa"),
        ),
      );
    return { ok: false, reason: "session_inactive" };
  }

  await db
    .update(sesionesEstudio)
    .set({ ultimoLatidoEn: now })
    .where(
      and(
        eq(sesionesEstudio.id, session.id),
        eq(sesionesEstudio.estado, "activa"),
      ),
    );

  return { ok: true, sessionId: session.id, ultimoLatidoEn: now };
}

/**
 * Closes all active study sessions that have not reported a heartbeat within 3 minutes,
 * recording ultimo_latido_en as fin_efectivo_en for accurate study-time analytics.
 */
export async function closeInactiveSessions(
  db: Db,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - SESSION_INACTIVITY_TIMEOUT_MS);

  const closed = await db
    .update(sesionesEstudio)
    .set({
      estado: "inactiva",
      finEfectivoEn: sql`${sesionesEstudio.ultimoLatidoEn}`,
    })
    .where(
      and(
        eq(sesionesEstudio.estado, "activa"),
        lt(sesionesEstudio.ultimoLatidoEn, cutoff),
      ),
    )
    .returning({ id: sesionesEstudio.id });

  return closed.length;
}
