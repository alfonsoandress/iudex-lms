import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import {
  finalizeEvaluationSession,
  getCompletedEvaluationReview,
  listOwnEvaluationAttempts,
  saveEvaluationAnswer,
  startOrResumeEvaluationSession,
} from "@/lib/evaluation/evaluation-service";
import { getTeacherAnalyticsOverview } from "./analytics-service";
import {
  getEvaluationInternalResults,
  getTeacherResultsOverview,
} from "./results-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("results-service & analytics-service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let studentAId: string;
  let studentBId: string;
  let bloqueTitle: string;
  let evalId: string;
  let repasoEvalId: string;
  let q1Id: string;
  let q2Id: string;
  let q1CorrectOptId: string;
  let q1WrongOptId: string;
  let q2CorrectOptId: string;
  let q2WrongOptId: string;
  let studentASessionId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    bloqueTitle = `Bloque Analítica ${suffix}`;

    const [pTeacher, pA, pB] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `prof-res-${suffix}@example.com`,
          nombre: "Prof. Analítica",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `alumna-res-a-${suffix}@example.com`,
          nombre: "Elena Resultados A",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `alumno-res-b-${suffix}@example.com`,
          nombre: "Marcos Resultados B",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    if (!pTeacher || !pA || !pB) throw new Error("Failed to seed profiles");
    studentAId = pA.id;
    studentBId = pB.id;

    teacher = {
      perfilId: pTeacher.id,
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };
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

    const [blk] = await conn.db
      .insert(bloques)
      .values({
        slug: `bloque-res-${suffix}`,
        tituloVisible: bloqueTitle,
        orden: 9000 + Math.floor(Math.random() * 900),
      })
      .returning();

    if (!blk) throw new Error("Failed to seed block");

    const [temaRepaso, tema1] = await conn.db
      .insert(temas)
      .values([
        {
          bloqueId: blk.id,
          slug: `repaso-${suffix}`,
          tituloVisible: "Repaso",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          bloqueId: blk.id,
          slug: `tema-1-${suffix}`,
          numeroTema: 1,
          tituloVisible: "Tema 1",
          orden: 2,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    if (!temaRepaso || !tema1) throw new Error("Failed to seed temas");

    const [subRepaso, subTema1] = await conn.db
      .insert(subtemas)
      .values([
        {
          temaId: temaRepaso.id,
          slug: "formularios",
          tituloVisible: "Formularios",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          temaId: tema1.id,
          slug: "formularios",
          tituloVisible: "Formularios",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    if (!subRepaso || !subTema1) throw new Error("Failed to seed subtemas");

    const [ev, repasoEv] = await conn.db
      .insert(evaluaciones)
      .values([
        {
          bloqueId: blk.id,
          subtemaId: subTema1.id,
          slug: `test-analitica-${suffix}`,
          tipo: "test_tema",
          tituloVisible: `Test Analítica ${suffix}`,
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          bloqueId: blk.id,
          subtemaId: subRepaso.id,
          slug: `repaso-analitica-${suffix}`,
          tipo: "test_repaso",
          tituloVisible: `Test Repaso A ${suffix}`,
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
      ])
      .returning();

    if (!ev || !repasoEv) throw new Error("Failed to seed evaluations");
    evalId = ev.id;
    repasoEvalId = repasoEv.id;

    const [q1, q2] = await conn.db
      .insert(preguntas)
      .values([
        {
          evaluacionId: ev.id,
          orden: 1,
          enunciado: "¿Plazo general de recurso de reposición civil?",
          referenciaLegal: "Art. 452.1 LEC",
        },
        {
          evaluacionId: ev.id,
          orden: 2,
          enunciado: "¿Plazo para interponer recurso de apelación civil?",
          referenciaLegal: "Art. 458.1 LEC",
        },
      ])
      .returning();

    if (!q1 || !q2) throw new Error("Failed to seed questions");
    q1Id = q1.id;
    q2Id = q2.id;

    const opts = await conn.db
      .insert(opcionesRespuesta)
      .values([
        { preguntaId: q1.id, orden: 1, texto: "5 días hábiles", esCorrecta: true },
        { preguntaId: q1.id, orden: 2, texto: "10 días hábiles", esCorrecta: false },
        { preguntaId: q2.id, orden: 1, texto: "20 días hábiles", esCorrecta: true },
        { preguntaId: q2.id, orden: 2, texto: "30 días hábiles", esCorrecta: false },
      ])
      .returning();

    q1CorrectOptId = opts[0]!.id;
    q1WrongOptId = opts[1]!.id;
    q2CorrectOptId = opts[2]!.id;
    q2WrongOptId = opts[3]!.id;

    // Student A: Q1 wrong, Q2 correct => 1 hit, 1 miss
    const sA = await startOrResumeEvaluationSession(conn.db, studentA, {
      evaluacionId: evalId,
      ipHash: "ip-a",
      uaHash: "ua-a",
    });
    if (sA.status !== "started") throw new Error("expected student A started");
    studentASessionId = sA.session.sesionId;

    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: studentASessionId,
      preguntaId: q1Id,
      opcionId: q1WrongOptId,
    });
    await saveEvaluationAnswer(conn.db, studentA, {
      sesionId: studentASessionId,
      preguntaId: q2Id,
      opcionId: q2CorrectOptId,
    });
    await finalizeEvaluationSession(conn.db, studentA, {
      sesionId: studentASessionId,
    });

    // Student B: Q1 wrong, Q2 wrong => 0 hits, 2 misses
    const sB = await startOrResumeEvaluationSession(conn.db, studentB, {
      evaluacionId: evalId,
      ipHash: "ip-b",
      uaHash: "ua-b",
    });
    if (sB.status !== "started") throw new Error("expected student B started");

    await saveEvaluationAnswer(conn.db, studentB, {
      sesionId: sB.session.sesionId,
      preguntaId: q1Id,
      opcionId: q1WrongOptId,
    });
    await saveEvaluationAnswer(conn.db, studentB, {
      sesionId: sB.session.sesionId,
      preguntaId: q2Id,
      opcionId: q2WrongOptId,
    });
    await finalizeEvaluationSession(conn.db, studentB, {
      sesionId: sB.session.sesionId,
    });

    // Teacher practice attempt: Q1 correct, Q2 correct (MUST NOT pollute student stats)
    const sT = await startOrResumeEvaluationSession(conn.db, teacher, {
      evaluacionId: evalId,
      ipHash: "ip-t",
      uaHash: "ua-t",
    });
    if (sT.status !== "started") throw new Error("expected teacher started");
    await saveEvaluationAnswer(conn.db, teacher, {
      sesionId: sT.session.sesionId,
      preguntaId: q1Id,
      opcionId: q1CorrectOptId,
    });
    await saveEvaluationAnswer(conn.db, teacher, {
      sesionId: sT.session.sesionId,
      preguntaId: q2Id,
      opcionId: q2CorrectOptId,
    });
    await finalizeEvaluationSession(conn.db, teacher, {
      sesionId: sT.session.sesionId,
    });
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("computes per-test internal results with exact failing students and excludes teacher practice runs", async () => {
    const internal = await getEvaluationInternalResults(
      conn.db,
      teacher,
      evalId,
    );
    expect(internal).not.toBeNull();
    if (!internal) throw new Error("expected internal results");

    expect(internal.resumen.intentosCompletados).toBe(2);
    expect(internal.resumen.alumnosDistintos).toBe(2);
    expect(internal.intentosAlumnos).toHaveLength(2);
    expect(internal.resumenPorAlumno).toHaveLength(2);

    const q1Stats = internal.preguntasAnalisis.find((q) => q.preguntaId === q1Id);
    expect(q1Stats?.fallos).toBe(2);
    expect(q1Stats?.aciertos).toBe(0);
    expect(q1Stats?.alumnosQueFallaron.map((s) => s.perfilId).sort()).toEqual(
      [studentAId, studentBId].sort(),
    );
    expect(q1Stats?.alumnosQueFallaron[0]?.ultimaOpcionMarcada).toBe(
      "10 días hábiles",
    );

    const q2Stats = internal.preguntasAnalisis.find((q) => q.preguntaId === q2Id);
    expect(q2Stats?.aciertos).toBe(1);
    expect(q2Stats?.fallos).toBe(1);
    expect(q2Stats?.alumnosQueFallaron).toHaveLength(1);
    expect(q2Stats?.alumnosQueFallaron[0]?.perfilId).toBe(studentBId);
    expect(q2Stats?.alumnosQueAcertaron).toHaveLength(1);
    expect(q2Stats?.alumnosQueAcertaron[0]?.perfilId).toBe(studentAId);
  });

  it("returns hierarchical category/tema/repaso metadata and interactive chart dataset without teacher runs", async () => {
    const overview = await getTeacherResultsOverview(conn.db, teacher);
    const evalSummary = overview.evaluaciones.find((e) => e.id === evalId);
    const repasoSummary = overview.evaluaciones.find(
      (e) => e.id === repasoEvalId,
    );

    expect(evalSummary).toBeDefined();
    expect(evalSummary?.bloqueTitulo).toBe(bloqueTitle);
    expect(evalSummary?.temaTitulo).toBe("Tema 1");
    expect(evalSummary?.esRepaso).toBe(false);
    expect(evalSummary?.intentosCompletados).toBe(2);
    expect(evalSummary?.alumnosDistintos).toBe(2);
    expect(evalSummary?.totalFallos).toBe(3);
    expect(evalSummary?.totalAciertos).toBe(1);
    expect(evalSummary?.preguntaMasFallada?.preguntaId).toBe(q1Id);

    // Repaso must be flagged with esRepaso = true and placed after regular Temas
    expect(repasoSummary?.esRepaso).toBe(true);
    expect(repasoSummary?.temaTitulo).toBe("Repaso");
    expect(repasoSummary!.temaOrden).toBeGreaterThan(evalSummary!.temaOrden);

    // Interactive chart dataset includes both student attempts and excludes teacher attempt
    const chartPoints = overview.intentosDataset.filter(
      (pt) => pt.evaluacionId === evalId,
    );
    expect(chartPoints).toHaveLength(2);
    expect(chartPoints.map((pt) => pt.perfilId).sort()).toEqual(
      [studentAId, studentBId].sort(),
    );

    // Dashboard analytics returns clean evaluation metrics without study-hour tracking
    const dashboardStats = await getTeacherAnalyticsOverview(conn.db, teacher);
    expect(dashboardStats.intentosCompletados).toBeGreaterThanOrEqual(2);
    expect("minutosEstudioTotales" in dashboardStats).toBe(false);
    expect("alumnosOnlineAhora" in dashboardStats).toBe(false);
  });

  it("enforces strict role isolation for students and isolates own attempt history", async () => {
    await expect(
      getTeacherResultsOverview(conn.db, studentA),
    ).rejects.toThrow("Teacher role required");
    await expect(
      getEvaluationInternalResults(conn.db, studentA, evalId),
    ).rejects.toThrow("Teacher role required");

    const ownAttemptsA = await listOwnEvaluationAttempts(
      conn.db,
      studentA,
      evalId,
    );
    expect(ownAttemptsA).toHaveLength(1);
    expect(ownAttemptsA?.[0]?.id).toBe(studentASessionId);
    expect(ownAttemptsA?.[0]?.aciertos).toBe(1);
    expect(ownAttemptsA?.[0]?.fallos).toBe(1);

    const teacherAttempts = await listOwnEvaluationAttempts(
      conn.db,
      teacher,
      evalId,
    );
    expect(teacherAttempts).toHaveLength(1);

    const reviewByOwner = await getCompletedEvaluationReview(
      conn.db,
      studentA,
      studentASessionId,
    );
    expect(reviewByOwner?.alumno?.perfilId).toBe(studentAId);
    expect(
      await getCompletedEvaluationReview(conn.db, studentB, studentASessionId),
    ).toBeNull();
    const reviewByTeacher = await getCompletedEvaluationReview(
      conn.db,
      teacher,
      studentASessionId,
    );
    expect(reviewByTeacher?.alumno?.nombre).toBe("Elena Resultados A");
  });
});
