import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import {
  createEphemeralStudySession,
  revokeSessionByToken,
  verifyActiveSession,
} from "./session-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M2.1 ephemeral study session service (PostgreSQL 16 integration)", () => {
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

  it("stores only hashed tokens, supersedes previous active sessions atomically, and revokes on logout", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "sesion.m21@iudex.test",
        nombre: "Alumno M2.1",
        rol: "alumno",
        activo: true,
        politicaAceptada: true,
      })
      .returning();

    const first = await createEphemeralStudySession(conn.db, {
      perfilId: student!.id,
      ipHash: "ip-hash-1",
      uaHash: "ua-hash-1",
    });

    expect(first.supersededPrevious).toBe(false);

    // Ensure raw token is never stored in PostgreSQL
    const [stored] = await conn.db
      .select()
      .from(sesionesEstudio)
      .where(eq(sesionesEstudio.id, first.sessionId))
      .limit(1);
    expect(stored?.tokenHash).not.toBe(first.rawToken);
    expect(stored?.tokenHash).toHaveLength(64);

    const verifiedFirst = await verifyActiveSession(conn.db, first.rawToken);
    expect(verifiedFirst.status).toBe("valid");

    // Opening a second session atomically supersedes the first
    const second = await createEphemeralStudySession(conn.db, {
      perfilId: student!.id,
      ipHash: "ip-hash-2",
      uaHash: "ua-hash-2",
    });

    expect(second.supersededPrevious).toBe(true);
    expect((await verifyActiveSession(conn.db, first.rawToken)).status).toBe("superseded");
    expect((await verifyActiveSession(conn.db, second.rawToken)).status).toBe("valid");

    // Clean logout invalidates the active session
    const revoked = await revokeSessionByToken(conn.db, second.rawToken);
    expect(revoked).toBe(true);
    expect((await verifyActiveSession(conn.db, second.rawToken)).status).toBe("invalid");
  });
});
