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
  saveEvaluationAnswer,
  startOrResumeEvaluationSession,
} from "./evaluation-service";
import { listStudentFailedQuestions } from "./failed-questions-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("failed-questions-service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let evalId: string;
  let q1Id: string;
  let q1WrongId: string;
  let q2Id: string;
  let q2CorrectId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [pA, pB] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `fallos-a-${suffix}@example.com`,
          nombre: "Alumna Fallos A",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `fallos-b-${suffix}@example.com`,
          nombre: "Alumno Fallos B",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    studentA = {
      perfilId: pA!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    studentB = {
      perfilId: pB!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [ev] = await conn.db
      .insert(evaluaciones)
      .values({
        slug: `fallos-test-${suffix}`,
        tipo: "test_tema",
        tituloVisible: "Test Cuaderno de Fallos",
        estadoVisibilidad: "publicado",
        fechaPublicacion: new Date(Date.now() - 60_000),
      })
      .returning();
    evalId = ev!.id;

    const [q1, q2] = await conn.db
      .insert(preguntas)
      .values([
        {
          evaluacionId: evalId,
          orden: 1,
          enunciado: "Plazo de recurso de reposición civil",
          explicacion: "5 días hábiles según art. 452 LEC.",
          referenciaLegal: "Art. 452 LEC",
        },
        {
          evaluacionId: evalId,
          orden: 2,
          enunciado: "Mayoría para reforma de Ley Orgánica",
          explicacion: "Mayoría absoluta del Congreso (art. 81.2 CE).",
          referenciaLegal: "Art. 81.2 CE",
        },
      ])
      .returning();

    q1Id = q1!.id;
    q2Id = q2!.id;

    const opts = await conn.db
      .insert(opcionesRespuesta)
      .values([
        { preguntaId: q1Id, orden: 1, texto: "5 días hábiles", esCorrecta: true },
        { preguntaId: q1Id, orden: 2, texto: "10 días hábiles", esCorrecta: false },
        { preguntaId: q2Id, orden: 1, texto: "Mayoría absoluta", esCorrecta: true },
        { preguntaId: q2Id, orden: 2, texto: "Mayoría simple", esCorrecta: false },
      ])
      .returning();

    q1WrongId = opts[1]!.id;
    q2CorrectId = opts[2]!.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("aggregates repeated misses only from the student's completed attempts", async () => {
    // Attempt 1: miss Q1, hit Q2, finalize.
    const a1 = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: evalId,
      ipHash: "ip1",
      uaHash: "ua1",
    });
    if (a1.status !== "started") throw new Error("expected started a1");
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: a1.session.sesionId,
      preguntaId: q1Id,
      opcionId: q1WrongId,
    });
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: a1.session.sesionId,
      preguntaId: q2Id,
      opcionId: q2CorrectId,
    });
    await finalizeEvaluationSession(conn.db, studentA, {
      sesionId: a1.session.sesionId,
    });

    // Attempt 2: miss Q1 again, finalize.
    const a2 = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: evalId,
      ipHash: "ip1",
      uaHash: "ua1",
    });
    if (a2.status !== "started") throw new Error("expected started a2");
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: a2.session.sesionId,
      preguntaId: q1Id,
      opcionId: q1WrongId,
    });
    await finalizeEvaluationSession(conn.db, studentA, {
      sesionId: a2.session.sesionId,
    });

    // Attempt 3: still in progress (must NOT count in notebook).
    const a3 = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: evalId,
      ipHash: "ip1",
      uaHash: "ua1",
    });
    if (a3.status !== "started") throw new Error("expected started a3");
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: a3.session.sesionId,
      preguntaId: q1Id,
      opcionId: q1WrongId,
    });

    const notebookA = await listStudentFailedQuestions(conn.db, studentA);
    const notebookB = await listStudentFailedQuestions(conn.db, studentB);

    expect(notebookB).toHaveLength(0);
    expect(notebookA).toHaveLength(1);
    expect(notebookA[0]?.preguntaId).toBe(q1Id);
    expect(notebookA[0]?.numeroPregunta).toBe(1);
    expect(notebookA[0]?.vecesFallada).toBe(2);
    expect(notebookA[0]?.ultimaOpcionMarcada).toBe("10 días hábiles");
    expect(notebookA[0]?.opcionCorrecta).toBe("5 días hábiles");
    expect(notebookA[0]?.referenciaLegal).toBe("Art. 452 LEC");
  });
});
