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
  getCompletedEvaluationReview,
  listAuthorizedEvaluations,
  saveEvaluationAnswer,
  startOrResumeEvaluationSession,
} from "./evaluation-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("evaluation-service (Tests & Casos Prácticos on PostgreSQL 16)", () => {
  let conn: DatabaseConnection;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let casoId: string;
  let futureEvalId: string;
  let q1Id: string;
  let q1CorrectOptId: string;
  let q2Id: string;
  let q2WrongOptId: string;
  let q3Id: string;
  let q3WrongOptId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [pA, pB] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `eval-a-${suffix}@example.com`,
          nombre: "Alumna Eval A",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `eval-b-${suffix}@example.com`,
          nombre: "Alumno Eval B",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    if (!pA || !pB) throw new Error("Failed to seed profiles");

    studentA = {
      perfilId: pA.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    studentB = {
      perfilId: pB.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [caso, futureEv] = await conn.db
      .insert(evaluaciones)
      .values([
        {
          slug: `caso-practico-${suffix}`,
          tipo: "caso_practico",
          tituloVisible: "Caso Práctico 01 — Juicio Verbal",
          enunciadoCompartido: "D. Juan presenta demanda de juicio verbal por 3.500 EUR...",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          slug: `test-futuro-${suffix}`,
          tipo: "test_tema",
          tituloVisible: "Test Tema 20 (Futuro)",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() + 86_400_000),
        },
      ])
      .returning();

    if (!caso || !futureEv) throw new Error("Failed to seed evaluations");
    casoId = caso.id;
    futureEvalId = futureEv.id;

    const insertedQuestions = await conn.db
      .insert(preguntas)
      .values([
        {
          evaluacionId: caso.id,
          orden: 1,
          enunciado: "¿Es preceptiva la intervención de abogado?",
          explicacion: "Supera los 2.000 EUR según art. 31 LEC.",
          referenciaLegal: "Art. 31.2.1º LEC",
        },
        {
          evaluacionId: caso.id,
          orden: 2,
          enunciado: "¿Cuál es el plazo de contestación en juicio verbal?",
          explicacion: "10 días hábiles según art. 438.1 LEC.",
          referenciaLegal: "Art. 438.1 LEC",
        },
        {
          evaluacionId: caso.id,
          orden: 3,
          enunciado: "¿Cabe recurso de apelación contra la sentencia?",
          explicacion: "Sí, al superar los 3.000 EUR (art. 455.1 LEC).",
          referenciaLegal: "Art. 455.1 LEC",
        },
      ])
      .returning();

    const [q1, q2, q3] = insertedQuestions;
    if (!q1 || !q2 || !q3) throw new Error("Failed to seed questions");
    q1Id = q1.id;
    q2Id = q2.id;
    q3Id = q3.id;

    const insertedOptions = await conn.db
      .insert(opcionesRespuesta)
      .values([
        { preguntaId: q1.id, orden: 1, texto: "Sí, es preceptiva", esCorrecta: true },
        { preguntaId: q1.id, orden: 2, texto: "No es preceptiva", esCorrecta: false },
        { preguntaId: q2.id, orden: 1, texto: "10 días hábiles", esCorrecta: true },
        { preguntaId: q2.id, orden: 2, texto: "20 días hábiles", esCorrecta: false },
        { preguntaId: q3.id, orden: 1, texto: "Sí, recurso de apelación", esCorrecta: true },
        { preguntaId: q3.id, orden: 2, texto: "No cabe recurso alguno", esCorrecta: false },
      ])
      .returning();

    q1CorrectOptId = insertedOptions[0]!.id;
    q2WrongOptId = insertedOptions[3]!.id;
    q3WrongOptId = insertedOptions[5]!.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("lists evaluations with calendar states and blocks starting future exams", async () => {
    const list = await listAuthorizedEvaluations(conn.db, studentA);
    const casoItem = list.find((e) => e.id === casoId);
    const futureItem = list.find((e) => e.id === futureEvalId);

    expect(casoItem?.estadoAcceso).toBe("disponible");
    expect(casoItem?.esCasoPractico).toBe(true);
    expect(casoItem?.totalPreguntas).toBe(3);
    expect(futureItem?.estadoAcceso).toBe("proximo");

    const blockedStart = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: futureEvalId,
      ipHash: "ip-hash",
      uaHash: "ua-hash",
    });
    expect(blockedStart.status).toBe("not_found_or_locked");
  });

  it("runs full attempt lifecycle without leaking answers, enforces ownership, and grades accurately", async () => {
    const started = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: casoId,
      ipHash: "ip-hash-a",
      uaHash: "ua-hash-a",
    });
    expect(started.status).toBe("started");
    if (started.status !== "started") throw new Error("expected started");

    const { sesionId, evaluacion, preguntas: examQuestions } = started.session;
    expect(evaluacion.enunciadoCompartido).toContain("3.500 EUR");
    expect(examQuestions).toHaveLength(3);
    // Ensure answer keys and legal explanations are never exposed during active exam.
    expect("explicacion" in (examQuestions[0] ?? {})).toBe(false);
    expect("esCorrecta" in (examQuestions[0]?.opciones[0] ?? {})).toBe(false);

    // Save Q1 (correct), Q2 (wrong), Q3 (wrong then cleared to blank).
    const s1 = await saveEvaluationAnswer(conn.db, studentA, {
      sesionId,
      preguntaId: q1Id,
      opcionId: q1CorrectOptId,
    });
    expect(s1.status).toBe("saved");

    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId,
      preguntaId: q2Id,
      opcionId: q2WrongOptId,
    });
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId,
      preguntaId: q3Id,
      opcionId: q3WrongOptId,
    });
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId,
      preguntaId: q3Id,
      opcionId: null,
    });

    // Resuming returns the same session with saved answers preserved.
    const resumed = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: casoId,
      ipHash: "ip-hash-a",
      uaHash: "ua-hash-a",
    });
    expect(resumed.status).toBe("resumed");
    if (resumed.status !== "resumed") throw new Error("expected resumed");
    expect(resumed.session.sesionId).toBe(sesionId);
    expect(resumed.session.preguntas[0]?.opcionSeleccionadaId).toBe(q1CorrectOptId);
    expect(resumed.session.preguntas[2]?.opcionSeleccionadaId).toBeNull();

    // Student B cannot mutate or finalize Student A's attempt.
    const crossSave = await saveEvaluationAnswer(conn.db, studentB, {
      sesionId,
      preguntaId: q1Id,
      opcionId: null,
    });
    expect(crossSave.status).toBe("session_not_found");

    const crossFinalize = await finalizeEvaluationSession(conn.db, studentB, {
      sesionId,
    });
    expect(crossFinalize.status).toBe("session_not_found");

    // Finalize by owner: 1 hit, 1 error (-0.25), 1 blank => raw 0.75 / 3 => 2.5 / 10.
    const finalized = await finalizeEvaluationSession(conn.db, studentA, {
      sesionId,
    });
    expect(finalized.status).toBe("completed");
    if (finalized.status !== "completed") throw new Error("expected completed");

    expect(finalized.review.puntuacion.aciertos).toBe(1);
    expect(finalized.review.puntuacion.fallos).toBe(1);
    expect(finalized.review.puntuacion.blancas).toBe(1);
    expect(finalized.review.puntuacion.notaSobre10).toBe(2.5);
    expect(finalized.review.preguntas[0]?.referenciaLegal).toBe("Art. 31.2.1º LEC");

    // Saving after completion is rejected.
    const lateSave = await saveEvaluationAnswer(conn.db, studentA, {
      sesionId,
      preguntaId: q3Id,
      opcionId: q3WrongOptId,
    });
    expect(lateSave).toEqual({
      status: "session_not_active",
      estado: "completada",
    });

    // Cross-student review is denied; owner review succeeds.
    expect(await getCompletedEvaluationReview(conn.db, studentB, sesionId)).toBeNull();
    expect(await getCompletedEvaluationReview(conn.db, studentA, sesionId)).not.toBeNull();
  });
});
