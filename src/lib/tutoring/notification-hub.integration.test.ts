import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { TutoringNotificationHub } from "./notification-hub";
import {
  TUTORING_PG_CHANNEL,
  type TutoringNotifyPayload,
} from "./tutoring-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("TutoringNotificationHub (PostgreSQL 16 LISTEN/NOTIFY fan-out)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  async function notify(payload: unknown) {
    await conn.db.execute(
      sql`SELECT pg_notify(${TUTORING_PG_CHANNEL}, ${JSON.stringify(payload)})`,
    );
  }

  async function countListenConnections(): Promise<number> {
    const result = await conn.pool.query<{ total: string }>(
      `SELECT count(*)::text AS total FROM pg_stat_activity
       WHERE datname = current_database() AND query ILIKE 'LISTEN ${TUTORING_PG_CHANNEL}%'`,
    );
    return Number(result.rows[0]?.total ?? 0);
  }

  it("shares one LISTEN connection across subscribers and releases it when the last leaves", async () => {
    const hub = new TutoringNotificationHub(TEST_DATABASE_URL);
    const receivedA: TutoringNotifyPayload[] = [];
    const receivedB: TutoringNotifyPayload[] = [];

    const unsubscribeA = await hub.subscribe((p) => receivedA.push(p));
    const unsubscribeB = await hub.subscribe((p) => receivedB.push(p));

    expect(hub.isListening).toBe(true);
    expect(hub.subscriberCount).toBe(2);
    expect(await countListenConnections()).toBe(1);

    const valid: TutoringNotifyPayload = {
      type: "new_message",
      messageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      alumnoId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      emisorId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      receptorId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      creadoEn: new Date().toISOString(),
    };

    await notify({ type: "garbage" });
    await notify(valid);
    await wait(150);

    expect(receivedA).toEqual([valid]);
    expect(receivedB).toEqual([valid]);

    await unsubscribeA();
    await unsubscribeA();
    expect(hub.isListening).toBe(true);

    await unsubscribeB();
    expect(hub.isListening).toBe(false);
    expect(hub.subscriberCount).toBe(0);

    await wait(100);
    expect(await countListenConnections()).toBe(0);
  });

  it("rejects unsafe channel identifiers", () => {
    expect(
      () => new TutoringNotificationHub(TEST_DATABASE_URL, "x; DROP TABLE perfiles"),
    ).toThrow();
  });
});
