import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { eventosAuditoria } from "@/db/schema/identity";
import { recordAuditEvent } from "./audit-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M2.6 minimized audit service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(eventosAuditoria);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("hashes IP/UA with salt and redacts sensitive metadata keys before persisting", async () => {
    const rawIp = "203.0.113.42";
    const rawUa = "Mozilla/5.0 TestBrowser";

    const id = await recordAuditEvent(conn.db, {
      tipoEvento: "rate_limit_exceeded",
      recurso: "/api/auth/google/start",
      rawIp,
      rawUserAgent: rawUa,
      hashSalt: "s".repeat(32),
      metadatos: {
        attempt: 11,
        authorization: "Bearer secret-token",
      },
    });

    const [row] = await conn.db
      .select()
      .from(eventosAuditoria)
      .where(eq(eventosAuditoria.id, id));

    expect(row?.ipHash).toHaveLength(64);
    expect(row?.ipHash).not.toBe(rawIp);
    expect(row?.uaHash).toHaveLength(64);
    expect(row?.uaHash).not.toBe(rawUa);
    expect(row?.metadatos).toEqual({
      attempt: 11,
      authorization: "[REDACTED]",
    });
  });
});
