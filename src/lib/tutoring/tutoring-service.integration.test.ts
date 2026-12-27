import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { perfiles } from "@/db/schema/identity";
import {
  listTeacherConversations,
  listThreadMessages,
  markThreadAsRead,
  sendTutoringMessage,
  TUTORING_PG_CHANNEL,
  type TutoringNotifyPayload,
} from "./tutoring-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("tutoring-service (asymmetric threads & PG NOTIFY on PostgreSQL 16)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let studentA: ActorContext;
  let studentB: ActorContext;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [t, a, b] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `prof-tut-${suffix}@example.com`,
          nombre: "Profesor Tutor",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `alumna-tut-a-${suffix}@example.com`,
          nombre: "Alumna Tutoría A",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `alumno-tut-b-${suffix}@example.com`,
          nombre: "Alumno Tutoría B",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    teacher = {
      perfilId: t!.id,
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };
    studentA = {
      perfilId: a!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    studentB = {
      perfilId: b!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("enforces asymmetric isolation, marks read, and emits PG NOTIFY", async () => {
    const listener = new Client({ connectionString: TEST_DATABASE_URL });
    await listener.connect();
    await listener.query(`LISTEN ${TUTORING_PG_CHANNEL}`);

    const notifications: TutoringNotifyPayload[] = [];
    listener.on("notification", (msg) => {
      if (msg.channel === TUTORING_PG_CHANNEL && msg.payload) {
        notifications.push(JSON.parse(msg.payload) as TutoringNotifyPayload);
      }
    });

    try {
      const sentByA = await sendTutoringMessage(conn.db, studentA, {
        // Attempting to spoof studentB's thread must be ignored for student role.
        alumnoId: studentB.perfilId,
        cuerpo: "Profesor, tengo duda con el art. 438 LEC.",
      });
      expect(sentByA.status).toBe("sent");
      if (sentByA.status !== "sent") throw new Error("expected sent");
      expect(sentByA.message.alumnoId).toBe(studentA.perfilId);

      // Wait briefly for PG NOTIFY delivery.
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(
        notifications.some((n) => n.messageId === sentByA.message.id),
      ).toBe(true);

      // Student B cannot see Student A's messages even if passing Student A's id.
      const bView = await listThreadMessages(conn.db, studentB, {
        alumnoId: studentA.perfilId,
      });
      expect(bView).toHaveLength(0);

      // Teacher inbox shows Student A with 1 unread and Student B with 0 unread.
      const inbox = await listTeacherConversations(conn.db, teacher);
      const rowA = inbox.find((c) => c.alumnoId === studentA.perfilId);
      const rowB = inbox.find((c) => c.alumnoId === studentB.perfilId);

      expect(rowA?.noLeidos).toBe(1);
      expect(rowB?.noLeidos).toBe(0);

      // Teacher marks Student A's thread as read and replies.
      const readRes = await markThreadAsRead(conn.db, teacher, {
        alumnoId: studentA.perfilId,
      });
      expect(readRes.updatedCount).toBe(1);

      const reply = await sendTutoringMessage(conn.db, teacher, {
        alumnoId: studentA.perfilId,
        cuerpo: "Son 10 días hábiles en juicio verbal.",
      });
      expect(reply.status).toBe("sent");

      const threadA = await listThreadMessages(conn.db, studentA);
      expect(threadA).toHaveLength(2);
      expect(threadA[1]?.cuerpo).toContain("10 días hábiles");
    } finally {
      await listener.end();
    }
  });
});
