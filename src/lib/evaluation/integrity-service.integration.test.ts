import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import {
  finalizeEvaluationSession,
  startOrResumeEvaluationSession,
} from "./evaluation-service";
import { recordIntegrityIncident } from "./integrity-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("integrity-service (passive exam monitoring on PostgreSQL 16)", () => {
  let conn: DatabaseConnection;
  let student: ActorContext;
  let evalId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [profile] = await conn.db
      .insert(perfiles)
      .values({
        email: `integrity-${suffix}@example.com`,
        nombre: "Alumno Integridad",
        rol: "alumno",
        activo: true,
        politicaAceptada: true,
      })
      .returning();
    if (!profile) throw new Error("Failed to seed profile");

    student = {
      perfilId: profile.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [ev] = await conn.db
      .insert(evaluaciones)
      .values({
        slug: `integrity-test-${suffix}`,
        tipo: "test_tema",
        tituloVisible: "Test Control Integridad",
        estadoVisibilidad: "publicado",
        fechaPublicacion: new Date(Date.now() - 60_000),
      })
      .returning();
    if (!ev) throw new Error("Failed to seed evaluation");
    evalId = ev.id;

    const [q] = await conn.db
      .insert(preguntas)
      .values({
        evaluacionId: ev.id,
        orden: 1,
        enunciado: "Pregunta de prueba",
      })
      .returning();
    await conn.db.insert(opcionesRespuesta).values({
      preguntaId: q!.id,
      orden: 1,
      texto: "Opción A",
      esCorrecta: true,
    });
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("logs integrity incidents in audit trail and freezes session once threshold is reached", async () => {
    const started = await startOrResumeEvaluationSession(conn.db, student, {
      evaluacionId: evalId,
      ipHash: "ip-int",
      uaHash: "ua-int",
    });
    if (started.status !== "started") throw new Error("expected started");
    const { sesionId } = started.session;

    const first = await recordIntegrityIncident(conn.db, student, {
      sesionId,
      tipo: "tab_hidden",
      rawIp: "127.0.0.1",
      rawUserAgent: "Mozilla/5.0",
      hashSalt: "test-salt-with-sufficient-entropy-32-chars",
      freezeThreshold: 2,
    });
    expect(first).toEqual({
      status: "recorded",
      totalIncidents: 1,
      frozen: false,
    });

    const second = await recordIntegrityIncident(conn.db, student, {
      sesionId,
      tipo: "window_blur",
      rawIp: "127.0.0.1",
      rawUserAgent: "Mozilla/5.0",
      hashSalt: "test-salt-with-sufficient-entropy-32-chars",
      freezeThreshold: 2,
    });
    expect(second).toEqual({
      status: "recorded",
      totalIncidents: 2,
      frozen: true,
    });

    const finalized = await finalizeEvaluationSession(conn.db, student, {
      sesionId,
    });
    expect(finalized.status).toBe("session_frozen");
  });
});
