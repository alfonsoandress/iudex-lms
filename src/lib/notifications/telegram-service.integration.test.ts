import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import {
  enqueueTelegramNotification,
  processPendingTelegramOutbox,
} from "./telegram-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("telegram-service outbox (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("enqueues idempotently and delivers via mocked Telegram Bot API", async () => {
    const key = `test-notif-${Date.now()}`;
    const first = await enqueueTelegramNotification(conn.db, {
      canal: "telegram_profesor",
      tipoEvento: "test_alert",
      claveIdempotencia: key,
      text: "Aviso de prueba IUDEX",
    });
    const duplicate = await enqueueTelegramNotification(conn.db, {
      canal: "telegram_profesor",
      tipoEvento: "test_alert",
      claveIdempotencia: key,
      text: "Aviso duplicado",
    });

    expect(first.enqueued).toBe(true);
    expect(duplicate.enqueued).toBe(false);

    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ ok: true, result: { message_id: 98765 } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );

    const result = await processPendingTelegramOutbox(conn.db, {
      botToken: "fake-bot-token",
      teacherChatId: "123456",
      fetchImpl: mockFetch,
    });

    expect(result.sent).toBeGreaterThanOrEqual(1);
    expect(result.failed).toBe(0);
  });
});
