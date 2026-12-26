import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import { createEphemeralStudySession } from "@/lib/auth/session-service";
import {
  closeInactiveSessions,
  recordSessionHeartbeat,
} from "./heartbeat-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M2.5 session heartbeat & bouncer (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(sesionesEstudio);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("updates heartbeat on active session and returns session_superseded when replaced", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "hb.bouncer@iudex.test",
        nombre: "Alumno Heartbeat",
        rol: "alumno",
        activo: true,
        politicaAceptada: true,
      })
      .returning();

    const t0 = new Date("2026-03-01T10:00:00Z");
    const t1 = new Date("2026-03-01T10:01:00Z");
    const t2 = new Date("2026-03-01T10:01:30Z");

    const first = await createEphemeralStudySession(conn.db, {
      perfilId: student!.id,
      ipHash: "ip-1",
      uaHash: "ua-1",
      now: t0,
    });

    const beat1 = await recordSessionHeartbeat(conn.db, {
      rawToken: first.rawToken,
      now: t1,
    });
    expect(beat1.ok).toBe(true);

    // Second login supersedes the first session
    const second = await createEphemeralStudySession(conn.db, {
      perfilId: student!.id,
      ipHash: "ip-2",
      uaHash: "ua-2",
      now: t2,
    });
    expect(second.supersededPrevious).toBe(true);

    const displacedBeat = await recordSessionHeartbeat(conn.db, {
      rawToken: first.rawToken,
      now: new Date("2026-03-01T10:02:00Z"),
    });
    expect(displacedBeat).toEqual({ ok: false, reason: "session_superseded" });
  });

  it("closes stale sessions after 3 minutes of inactivity using ultimo_latido_en as fin_efectivo_en", async () => {
    const [studentA, studentB] = await conn.db
      .insert(perfiles)
      .values([
        { email: "stale@iudex.test", nombre: "Stale", rol: "alumno", politicaAceptada: true },
        { email: "fresh@iudex.test", nombre: "Fresh", rol: "alumno", politicaAceptada: true },
      ])
      .returning();

    const t0 = new Date("2026-03-01T10:00:00Z");
    const tFresh = new Date("2026-03-01T10:02:30Z");
    const tCheck = new Date("2026-03-01T10:04:00Z");

    const staleSession = await createEphemeralStudySession(conn.db, {
      perfilId: studentA!.id,
      ipHash: "ip-a",
      uaHash: "ua-a",
      now: t0,
    });

    const freshSession = await createEphemeralStudySession(conn.db, {
      perfilId: studentB!.id,
      ipHash: "ip-b",
      uaHash: "ua-b",
      now: t0,
    });
    await recordSessionHeartbeat(conn.db, {
      rawToken: freshSession.rawToken,
      now: tFresh,
    });

    const closedCount = await closeInactiveSessions(conn.db, tCheck);
    expect(closedCount).toBe(1);

    const [staleRow] = await conn.db
      .select()
      .from(sesionesEstudio)
      .where(eq(sesionesEstudio.id, staleSession.sessionId));
    expect(staleRow?.estado).toBe("inactiva");
    expect(staleRow?.finEfectivoEn?.toISOString()).toBe(t0.toISOString());

    const [freshRow] = await conn.db
      .select()
      .from(sesionesEstudio)
      .where(eq(sesionesEstudio.id, freshSession.sessionId));
    expect(freshRow?.estado).toBe("activa");
    expect(freshRow?.finEfectivoEn).toBeNull();
  });
});
