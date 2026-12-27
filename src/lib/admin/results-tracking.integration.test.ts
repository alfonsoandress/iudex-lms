import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { bloques } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import {
  finalizeEvaluationSession,
  getCompletedEvaluationReview,
  listOwnEvaluationAttempts,
  saveEvaluationAnswer,
  startOrResumeEvaluationSession,
} from "@/lib/evaluation/evaluation-service";
import {
  getEvaluationInternalResults,
  getTeacherResultsOverview,
} from "./results-service";
import {
  getStudentTrackingDetail,
  listStudentsTrackingOverview,
} from "./tracking-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("results-service & tracking-service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let studentAId: string;
  let studentBId: string;
  let evalId: string;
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
        tituloVisible: `Bloque Analítica ${suffix}`,
        orden: 9000 + Math.floor(Math.random() * 900),
      })
      .returning();

    if (!blk) throw new Error("Failed to seed block");

    const [ev] = await conn.db
      .insert(evaluaciones)
      .values({
        bloqueId: blk.id,
        slug: `test-analitica-${suffix}`,
        tipo: "test_tema",
        tituloVisible: `Test Analítica ${suffix}`,
        estadoVisibilidad: "publicado",
        fechaPublicacion: new Date(Date.now() - 60_000),
      })
      .returning();

    if (!ev) throw new Error("Failed to seed evaluation");
    evalId = ev.id;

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

    // Seed a study session for Student A (30 min, recent)
    const now = Date.now();
    await conn.db.insert(sesionesEstudio).values({
      perfilId: studentAId,
      tokenHash: `tok-res-a-${suffix}`,
      estado: "activa",
      inicioEn: new Date(now - 30 * 60_000),
      ultimoLatidoEn: new Date(now - 10_000),
      ipHash: "ip-a",
      uaHash: "ua-a",
    });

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

    // Only 2 student attempts (teacher's practice attempt is excluded)
    expect(internal.resumen.intentosCompletados).toBe(2);
    expect(internal.resumen.alumnosDistintos).toBe(2);
    expect(internal.intentosAlumnos).toHaveLength(2);
    expect(internal.resumenPorAlumno).toHaveLength(2);

    // Q1 was failed by both Student A and Student B
    const q1Stats = internal.preguntasAnalisis.find((q) => q.preguntaId === q1Id);
    expect(q1Stats?.fallos).toBe(2);
    expect(q1Stats?.aciertos).toBe(0);
    expect(q1Stats?.alumnosQueFallaron.map((s) => s.perfilId).sort()).toEqual(
      [studentAId, studentBId].sort(),
    );
    expect(q1Stats?.alumnosQueFallaron[0]?.ultimaOpcionMarcada).toBe(
      "10 días hábiles",
    );

    // Q2 was passed by Student A and failed by Student B
    const q2Stats = internal.preguntasAnalisis.find((q) => q.preguntaId === q2Id);
    expect(q2Stats?.aciertos).toBe(1);
    expect(q2Stats?.fallos).toBe(1);
    expect(q2Stats?.alumnosQueFallaron).toHaveLength(1);
    expect(q2Stats?.alumnosQueFallaron[0]?.perfilId).toBe(studentBId);
    expect(q2Stats?.alumnosQueAcertaron).toHaveLength(1);
    expect(q2Stats?.alumnosQueAcertaron[0]?.perfilId).toBe(studentAId);
  });

  it("includes test metrics and failing students in teacher results overview", async () => {
    const overview = await getTeacherResultsOverview(conn.db, teacher);
    const evalSummary = overview.evaluaciones.find((e) => e.id === evalId);

    expect(evalSummary).toBeDefined();
    expect(evalSummary?.intentosCompletados).toBe(2);
    expect(evalSummary?.alumnosDistintos).toBe(2);
    expect(evalSummary?.totalFallos).toBe(3);
    expect(evalSummary?.totalAciertos).toBe(1);
    expect(evalSummary?.preguntaMasFallada?.preguntaId).toBe(q1Id);
    expect(evalSummary?.preguntaMasFallada?.totalFallos).toBe(2);
  });

  it("tracks student study sessions, performance by block, exam attempts, and failed questions", async () => {
    const trackingOverview = await listStudentsTrackingOverview(conn.db, teacher);
    const rowA = trackingOverview.alumnos.find((a) => a.perfilId === studentAId);
    expect(rowA).toBeDefined();
    expect(rowA?.enLinea).toBe(true);
    expect(rowA?.minutosEstudioTotales).toBeGreaterThanOrEqual(29);
    expect(rowA?.intentosCompletados).toBe(1);

    const detailA = await getStudentTrackingDetail(conn.db, teacher, studentAId);
    expect(detailA).not.toBeNull();
    expect(detailA?.resumenEvaluaciones.intentosCompletados).toBe(1);
    expect(detailA?.rendimientoPorBloque).toHaveLength(1);
    expect(detailA?.intentos).toHaveLength(1);
    expect(detailA?.preguntasMasFalladas).toHaveLength(1);
    expect(detailA?.preguntasMasFalladas[0]?.preguntaId).toBe(q1Id);
    expect(detailA?.preguntasMasFalladas[0]?.ultimaOpcionMarcada).toBe(
      "10 días hábiles",
    );
    expect(detailA?.sesionesEstudioRecientes).toHaveLength(1);

    // Teacher profile is not returned as a student tracking detail
    expect(
      await getStudentTrackingDetail(conn.db, teacher, teacher.perfilId),
    ).toBeNull();
  });

  it("enforces strict role isolation for students and isolates own attempt history", async () => {
    await expect(
      getTeacherResultsOverview(conn.db, studentA),
    ).rejects.toThrow("Teacher role required");
    await expect(
      getEvaluationInternalResults(conn.db, studentA, evalId),
    ).rejects.toThrow("Teacher role required");
    await expect(
      listStudentsTrackingOverview(conn.db, studentA),
    ).rejects.toThrow("Teacher role required");
    await expect(
      getStudentTrackingDetail(conn.db, studentA, studentBId),
    ).rejects.toThrow("Teacher role required");

    // Own attempt history only returns actor's own attempts
    const ownAttemptsA = await listOwnEvaluationAttempts(
      conn.db,
      studentA,
      evalId,
    );
    expect(ownAttemptsA).toHaveLength(1);
    expect(ownAttemptsA?.[0]?.id).toBe(studentASessionId);
    expect(ownAttemptsA?.[0]?.aciertos).toBe(1);
    expect(ownAttemptsA?.[0]?.fallos).toBe(1);

    // Teacher can also view their own practice attempts
    const teacherAttempts = await listOwnEvaluationAttempts(
      conn.db,
      teacher,
      evalId,
    );
    expect(teacherAttempts).toHaveLength(1);

    // Review access: Student A sees own, Student B denied, Teacher allowed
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
