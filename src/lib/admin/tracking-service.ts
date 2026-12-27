import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, matriculasBloques } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";
import { calculateEvaluationScore } from "@/lib/evaluation/scoring";
import { ONLINE_PRESENCE_WINDOW_MS } from "@/lib/tutoring/tutoring-service";

type Db = DatabaseConnection["db"];

const INACTIVITY_ALERT_MS = 7 * 24 * 60 * 60 * 1000;

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface StudentTrackingOverviewItem {
  perfilId: string;
  nombre: string;
  email: string;
  activo: boolean;
  politicaAceptada: boolean;
  enLinea: boolean;
  ultimoAccesoEn: Date | null;
  inactivoMas7Dias: boolean;
  minutosEstudioTotales: number;
  totalSesionesEstudio: number;
  intentosCompletados: number;
  testsDistintosCompletados: number;
  intentosCongelados: number;
  notaMediaSobre10: number | null;
  mejorNotaSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  totalBlancas: number;
  tasaAciertoPorcentaje: number | null;
  ultimoTestEn: Date | null;
}

export interface StudentsTrackingOverview {
  resumen: {
    totalAlumnos: number;
    alumnosActivos: number;
    alumnosOnlineAhora: number;
    alumnosInactivos: number;
    minutosEstudioTotales: number;
    intentosCompletados: number;
    notaMediaGlobal: number | null;
  };
  alumnos: StudentTrackingOverviewItem[];
}

export interface StudentTrackingAttemptItem {
  sesionId: string;
  evaluacionId: string;
  evaluacionTitulo: string;
  evaluacionTipo: TipoEvaluacion;
  bloqueTitulo: string | null;
  estado: "en_curso" | "completada" | "congelada";
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number | null;
  porcentajeAciertos: number | null;
  motivoCongelacion: string | null;
  inicioEn: Date;
  finEn: Date | null;
}

export interface StudentBlockPerformanceItem {
  bloqueTitulo: string;
  intentosCompletados: number;
  testsDistintos: number;
  notaMediaSobre10: number;
  aciertos: number;
  fallos: number;
  tasaAciertoPorcentaje: number;
}

export interface StudentFailedQuestionSummary {
  preguntaId: string;
  evaluacionId: string;
  evaluacionTitulo: string;
  orden: number;
  enunciado: string;
  vecesFallada: number;
  ultimoFalloEn: Date;
  ultimaOpcionMarcada: string | null;
  opcionCorrecta: string | null;
}

export interface StudentStudySessionItem {
  id: string;
  estado: "activa" | "cerrada" | "sustituida" | "inactiva";
  inicioEn: Date;
  ultimoLatidoEn: Date;
  finEfectivoEn: Date | null;
  duracionMinutos: number;
}

export interface StudentTrackingDetail {
  alumno: {
    perfilId: string;
    nombre: string;
    email: string;
    dni: string | null;
    activo: boolean;
    politicaAceptada: boolean;
    enLinea: boolean;
    ultimoAccesoEn: Date | null;
    inactivoMas7Dias: boolean;
    minutosEstudioTotales: number;
    totalSesionesEstudio: number;
    accesoCursosRestringido: boolean;
    bloquesMatriculados: string[];
  };
  resumenEvaluaciones: {
    intentosCompletados: number;
    testsDistintosCompletados: number;
    intentosEnCurso: number;
    intentosCongelados: number;
    notaMediaSobre10: number | null;
    mejorNotaSobre10: number | null;
    totalAciertos: number;
    totalFallos: number;
    totalBlancas: number;
    tasaAciertoPorcentaje: number | null;
  };
  rendimientoPorBloque: StudentBlockPerformanceItem[];
  intentos: StudentTrackingAttemptItem[];
  preguntasMasFalladas: StudentFailedQuestionSummary[];
  sesionesEstudioRecientes: StudentStudySessionItem[];
}

/**
 * Lists all students with study time, online/inactivity status, completed tests,
 * average score, and hit/miss accuracy for the teacher tracking dashboard.
 */
export async function listStudentsTrackingOverview(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<StudentsTrackingOverview> {
  assertTeacher(actor);

  const [students, studySessions, evalSessions, questionCounts] =
    await Promise.all([
      db
        .select({
          id: perfiles.id,
          nombre: perfiles.nombre,
          email: perfiles.email,
          activo: perfiles.activo,
          politicaAceptada: perfiles.politicaAceptada,
        })
        .from(perfiles)
        .where(eq(perfiles.rol, "alumno"))
        .orderBy(asc(perfiles.nombre)),
      db
        .select({
          perfilId: sesionesEstudio.perfilId,
          estado: sesionesEstudio.estado,
          inicioEn: sesionesEstudio.inicioEn,
          ultimoLatidoEn: sesionesEstudio.ultimoLatidoEn,
          finEfectivoEn: sesionesEstudio.finEfectivoEn,
        })
        .from(sesionesEstudio)
        .innerJoin(perfiles, eq(perfiles.id, sesionesEstudio.perfilId))
        .where(eq(perfiles.rol, "alumno")),
      db
        .select({
          perfilId: sesionesEvaluacion.perfilId,
          evaluacionId: sesionesEvaluacion.evaluacionId,
          estado: sesionesEvaluacion.estado,
          aciertos: sesionesEvaluacion.aciertos,
          fallos: sesionesEvaluacion.fallos,
          blancas: sesionesEvaluacion.blancas,
          inicioEn: sesionesEvaluacion.inicioEn,
        })
        .from(sesionesEvaluacion)
        .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
        .where(eq(perfiles.rol, "alumno")),
      db
        .select({
          evaluacionId: preguntas.evaluacionId,
          total: count(),
        })
        .from(preguntas)
        .groupBy(preguntas.evaluacionId),
    ]);

  const totalQuestionsByEval = new Map<string, number>();
  for (const q of questionCounts) {
    totalQuestionsByEval.set(q.evaluacionId, Number(q.total));
  }

  const onlineCutoff = now.getTime() - ONLINE_PRESENCE_WINDOW_MS;
  const inactivityCutoff = now.getTime() - INACTIVITY_ALERT_MS;

  const studyByStudent = new Map<
    string,
    { totalMs: number; count: number; online: boolean; lastAccess: Date | null }
  >();
  for (const s of studySessions) {
    const endMs = (s.finEfectivoEn ?? s.ultimoLatidoEn).getTime();
    const durationMs = Math.max(0, endMs - s.inicioEn.getTime());
    const entry = studyByStudent.get(s.perfilId) ?? {
      totalMs: 0,
      count: 0,
      online: false,
      lastAccess: null,
    };
    entry.totalMs += durationMs;
    entry.count += 1;
    if (s.estado === "activa" && s.ultimoLatidoEn.getTime() >= onlineCutoff) {
      entry.online = true;
    }
    if (
      !entry.lastAccess ||
      s.ultimoLatidoEn.getTime() > entry.lastAccess.getTime()
    ) {
      entry.lastAccess = s.ultimoLatidoEn;
    }
    studyByStudent.set(s.perfilId, entry);
  }

  const evalByStudent = new Map<
    string,
    {
      completed: number;
      distinctEvals: Set<string>;
      frozen: number;
      scores: number[];
      aciertos: number;
      fallos: number;
      blancas: number;
      lastTestAt: Date | null;
    }
  >();

  let globalCompleted = 0;
  let globalScoreSum = 0;

  for (const ev of evalSessions) {
    const entry = evalByStudent.get(ev.perfilId) ?? {
      completed: 0,
      distinctEvals: new Set<string>(),
      frozen: 0,
      scores: [],
      aciertos: 0,
      fallos: 0,
      blancas: 0,
      lastTestAt: null,
    };

    if (
      !entry.lastTestAt ||
      ev.inicioEn.getTime() > entry.lastTestAt.getTime()
    ) {
      entry.lastTestAt = ev.inicioEn;
    }

    if (ev.estado === "completada") {
      entry.completed += 1;
      entry.distinctEvals.add(ev.evaluacionId);
      entry.aciertos += ev.aciertos;
      entry.fallos += ev.fallos;
      entry.blancas += ev.blancas;

      const totalPreguntas = totalQuestionsByEval.get(ev.evaluacionId) ?? 0;
      const sc = calculateEvaluationScore({
        totalPreguntas,
        aciertos: ev.aciertos,
        fallos: ev.fallos,
      });
      entry.scores.push(sc.notaSobre10);
      globalCompleted += 1;
      globalScoreSum += sc.notaSobre10;
    } else if (ev.estado === "congelada") {
      entry.frozen += 1;
    }

    evalByStudent.set(ev.perfilId, entry);
  }

  let totalStudyMinutes = 0;
  let onlineCount = 0;
  let inactiveCount = 0;

  const alumnos: StudentTrackingOverviewItem[] = students.map((st) => {
    const study = studyByStudent.get(st.id);
    const ev = evalByStudent.get(st.id);

    const minutosEstudioTotales = study
      ? Math.round(study.totalMs / 60_000)
      : 0;
    totalStudyMinutes += minutosEstudioTotales;

    const enLinea = Boolean(study?.online);
    if (enLinea) onlineCount += 1;

    let ultimoAccesoEn: Date | null = study?.lastAccess ?? null;
    if (
      ev?.lastTestAt &&
      (!ultimoAccesoEn || ev.lastTestAt.getTime() > ultimoAccesoEn.getTime())
    ) {
      ultimoAccesoEn = ev.lastTestAt;
    }

    const inactivoMas7Dias =
      st.activo &&
      (ultimoAccesoEn === null || ultimoAccesoEn.getTime() < inactivityCutoff);
    if (inactivoMas7Dias) inactiveCount += 1;

    const scores = ev?.scores ?? [];
    const totalAciertos = ev?.aciertos ?? 0;
    const totalFallos = ev?.fallos ?? 0;
    const totalBlancas = ev?.blancas ?? 0;
    const totalSlots = totalAciertos + totalFallos + totalBlancas;

    return {
      perfilId: st.id,
      nombre: st.nombre,
      email: st.email,
      activo: st.activo,
      politicaAceptada: st.politicaAceptada,
      enLinea,
      ultimoAccesoEn,
      inactivoMas7Dias,
      minutosEstudioTotales,
      totalSesionesEstudio: study?.count ?? 0,
      intentosCompletados: ev?.completed ?? 0,
      testsDistintosCompletados: ev?.distinctEvals.size ?? 0,
      intentosCongelados: ev?.frozen ?? 0,
      notaMediaSobre10:
        scores.length > 0
          ? roundTwo(scores.reduce((a, b) => a + b, 0) / scores.length)
          : null,
      mejorNotaSobre10: scores.length > 0 ? Math.max(...scores) : null,
      totalAciertos,
      totalFallos,
      totalBlancas,
      tasaAciertoPorcentaje:
        totalSlots > 0 ? roundTwo((totalAciertos / totalSlots) * 100) : null,
      ultimoTestEn: ev?.lastTestAt ?? null,
    };
  });

  return {
    resumen: {
      totalAlumnos: students.length,
      alumnosActivos: students.filter((s) => s.activo).length,
      alumnosOnlineAhora: onlineCount,
      alumnosInactivos: inactiveCount,
      minutosEstudioTotales: totalStudyMinutes,
      intentosCompletados: globalCompleted,
      notaMediaGlobal:
        globalCompleted > 0 ? roundTwo(globalScoreSum / globalCompleted) : null,
    },
    alumnos,
  };
}

/**
 * Computes full individual tracking profile for a single student: study sessions,
 * performance by block, complete exam history, and most frequently failed questions.
 */
export async function getStudentTrackingDetail(
  db: Db,
  actor: ActorContext,
  perfilId: string,
  now: Date = new Date(),
): Promise<StudentTrackingDetail | null> {
  assertTeacher(actor);

  const [student] = await db
    .select()
    .from(perfiles)
    .where(and(eq(perfiles.id, perfilId), eq(perfiles.rol, "alumno")))
    .limit(1);

  if (!student) {
    return null;
  }

  const [
    studySessions,
    evalSessions,
    allBloques,
    enrolledRows,
    wrongAnswers,
  ] = await Promise.all([
    db
      .select()
      .from(sesionesEstudio)
      .where(eq(sesionesEstudio.perfilId, student.id))
      .orderBy(desc(sesionesEstudio.inicioEn)),
    db
      .select({
        sesionId: sesionesEvaluacion.id,
        evaluacionId: evaluaciones.id,
        evaluacionTitulo: evaluaciones.tituloVisible,
        evaluacionTipo: evaluaciones.tipo,
        bloqueTitulo: bloques.tituloVisible,
        estado: sesionesEvaluacion.estado,
        aciertos: sesionesEvaluacion.aciertos,
        fallos: sesionesEvaluacion.fallos,
        blancas: sesionesEvaluacion.blancas,
        motivoCongelacion: sesionesEvaluacion.motivoCongelacion,
        inicioEn: sesionesEvaluacion.inicioEn,
        finEn: sesionesEvaluacion.finEn,
      })
      .from(sesionesEvaluacion)
      .innerJoin(
        evaluaciones,
        eq(evaluaciones.id, sesionesEvaluacion.evaluacionId),
      )
      .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
      .where(eq(sesionesEvaluacion.perfilId, student.id))
      .orderBy(desc(sesionesEvaluacion.inicioEn)),
    db
      .select({ id: bloques.id, tituloVisible: bloques.tituloVisible })
      .from(bloques)
      .orderBy(asc(bloques.orden)),
    db
      .select({ bloqueId: matriculasBloques.bloqueId })
      .from(matriculasBloques)
      .where(eq(matriculasBloques.perfilId, student.id)),
    db
      .select({
        preguntaId: preguntas.id,
        evaluacionId: evaluaciones.id,
        evaluacionTitulo: evaluaciones.tituloVisible,
        orden: preguntas.orden,
        enunciado: preguntas.enunciado,
        opcionMarcadaId: respuestasEvaluacion.opcionId,
        respondidoEn: respuestasEvaluacion.respondidoEn,
      })
      .from(respuestasEvaluacion)
      .innerJoin(
        sesionesEvaluacion,
        eq(sesionesEvaluacion.id, respuestasEvaluacion.sesionId),
      )
      .innerJoin(preguntas, eq(preguntas.id, respuestasEvaluacion.preguntaId))
      .innerJoin(evaluaciones, eq(evaluaciones.id, preguntas.evaluacionId))
      .where(
        and(
          eq(sesionesEvaluacion.perfilId, student.id),
          eq(sesionesEvaluacion.estado, "completada"),
          eq(respuestasEvaluacion.esCorrecta, false),
        ),
      )
      .orderBy(desc(respuestasEvaluacion.respondidoEn)),
  ]);

  // Question counts for evaluations this student has attempted
  const attemptedEvalIds = [...new Set(evalSessions.map((e) => e.evaluacionId))];
  const questionCounts =
    attemptedEvalIds.length > 0
      ? await db
          .select({
            evaluacionId: preguntas.evaluacionId,
            total: count(),
          })
          .from(preguntas)
          .where(inArray(preguntas.evaluacionId, attemptedEvalIds))
          .groupBy(preguntas.evaluacionId)
      : [];

  const totalQuestionsByEval = new Map<string, number>();
  for (const row of questionCounts) {
    totalQuestionsByEval.set(row.evaluacionId, Number(row.total));
  }

  // Study sessions aggregation
  const onlineCutoff = now.getTime() - ONLINE_PRESENCE_WINDOW_MS;
  const inactivityCutoff = now.getTime() - INACTIVITY_ALERT_MS;
  let totalStudyMs = 0;
  let enLinea = false;
  let ultimoAccesoEn: Date | null = null;

  const sesionesEstudioRecientes: StudentStudySessionItem[] = [];
  for (const s of studySessions) {
    const endMs = (s.finEfectivoEn ?? s.ultimoLatidoEn).getTime();
    const durationMs = Math.max(0, endMs - s.inicioEn.getTime());
    totalStudyMs += durationMs;

    if (s.estado === "activa" && s.ultimoLatidoEn.getTime() >= onlineCutoff) {
      enLinea = true;
    }
    if (
      !ultimoAccesoEn ||
      s.ultimoLatidoEn.getTime() > ultimoAccesoEn.getTime()
    ) {
      ultimoAccesoEn = s.ultimoLatidoEn;
    }

    if (sesionesEstudioRecientes.length < 20) {
      sesionesEstudioRecientes.push({
        id: s.id,
        estado: s.estado,
        inicioEn: s.inicioEn,
        ultimoLatidoEn: s.ultimoLatidoEn,
        finEfectivoEn: s.finEfectivoEn,
        duracionMinutos: Math.round(durationMs / 60_000),
      });
    }
  }

  // Evaluation attempts & block breakdown
  const distinctCompletedEvals = new Set<string>();
  const scores: number[] = [];
  let intentosEnCurso = 0;
  let intentosCongelados = 0;
  let totalAciertos = 0;
  let totalFallos = 0;
  let totalBlancas = 0;

  const blockMap = new Map<
    string,
    {
      bloqueTitulo: string;
      scores: number[];
      distinctEvals: Set<string>;
      aciertos: number;
      fallos: number;
      blancas: number;
    }
  >();

  const intentos: StudentTrackingAttemptItem[] = evalSessions.map((s) => {
    const totalPreguntas = totalQuestionsByEval.get(s.evaluacionId) ?? 0;
    const score =
      s.estado === "completada"
        ? calculateEvaluationScore({
            totalPreguntas,
            aciertos: s.aciertos,
            fallos: s.fallos,
          })
        : null;

    if (!ultimoAccesoEn || s.inicioEn.getTime() > ultimoAccesoEn.getTime()) {
      ultimoAccesoEn = s.inicioEn;
    }

    if (s.estado === "completada" && score) {
      distinctCompletedEvals.add(s.evaluacionId);
      scores.push(score.notaSobre10);
      totalAciertos += s.aciertos;
      totalFallos += s.fallos;
      totalBlancas += s.blancas;

      const bTitle = s.bloqueTitulo ?? "Sin bloque asignado";
      const bEntry = blockMap.get(bTitle) ?? {
        bloqueTitulo: bTitle,
        scores: [],
        distinctEvals: new Set<string>(),
        aciertos: 0,
        fallos: 0,
        blancas: 0,
      };
      bEntry.scores.push(score.notaSobre10);
      bEntry.distinctEvals.add(s.evaluacionId);
      bEntry.aciertos += s.aciertos;
      bEntry.fallos += s.fallos;
      bEntry.blancas += s.blancas;
      blockMap.set(bTitle, bEntry);
    } else if (s.estado === "en_curso") {
      intentosEnCurso += 1;
    } else if (s.estado === "congelada") {
      intentosCongelados += 1;
    }

    return {
      sesionId: s.sesionId,
      evaluacionId: s.evaluacionId,
      evaluacionTitulo: s.evaluacionTitulo,
      evaluacionTipo: s.evaluacionTipo,
      bloqueTitulo: s.bloqueTitulo ?? null,
      estado: s.estado,
      totalPreguntas,
      aciertos: s.aciertos,
      fallos: s.fallos,
      blancas: s.blancas,
      notaSobre10: score ? score.notaSobre10 : null,
      porcentajeAciertos: score ? score.porcentajeAciertos : null,
      motivoCongelacion: s.motivoCongelacion,
      inicioEn: s.inicioEn,
      finEn: s.finEn,
    };
  });

  const rendimientoPorBloque: StudentBlockPerformanceItem[] = [
    ...blockMap.values(),
  ]
    .map((b) => {
      const slots = b.aciertos + b.fallos + b.blancas;
      return {
        bloqueTitulo: b.bloqueTitulo,
        intentosCompletados: b.scores.length,
        testsDistintos: b.distinctEvals.size,
        notaMediaSobre10: roundTwo(
          b.scores.reduce((acc, v) => acc + v, 0) / b.scores.length,
        ),
        aciertos: b.aciertos,
        fallos: b.fallos,
        tasaAciertoPorcentaje:
          slots > 0 ? roundTwo((b.aciertos / slots) * 100) : 0,
      };
    })
    .sort((a, b) => a.bloqueTitulo.localeCompare(b.bloqueTitulo, "es"));

  // Failed questions aggregation for this student
  const failedAgg = new Map<
    string,
    {
      preguntaId: string;
      evaluacionId: string;
      evaluacionTitulo: string;
      orden: number;
      enunciado: string;
      vecesFallada: number;
      ultimoFalloEn: Date;
      ultimaOpcionId: string | null;
    }
  >();

  for (const row of wrongAnswers) {
    if (row.opcionMarcadaId === null) continue;
    const existing = failedAgg.get(row.preguntaId);
    if (!existing) {
      failedAgg.set(row.preguntaId, {
        preguntaId: row.preguntaId,
        evaluacionId: row.evaluacionId,
        evaluacionTitulo: row.evaluacionTitulo,
        orden: row.orden,
        enunciado: row.enunciado,
        vecesFallada: 1,
        ultimoFalloEn: row.respondidoEn,
        ultimaOpcionId: row.opcionMarcadaId,
      });
    } else {
      existing.vecesFallada += 1;
      if (row.respondidoEn.getTime() > existing.ultimoFalloEn.getTime()) {
        existing.ultimoFalloEn = row.respondidoEn;
        existing.ultimaOpcionId = row.opcionMarcadaId;
      }
    }
  }

  const topFailed = [...failedAgg.values()]
    .sort((a, b) => {
      if (b.vecesFallada !== a.vecesFallada) {
        return b.vecesFallada - a.vecesFallada;
      }
      return b.ultimoFalloEn.getTime() - a.ultimoFalloEn.getTime();
    })
    .slice(0, 50);

  const failedQIds = topFailed.map((f) => f.preguntaId);
  const failedOptionRows =
    failedQIds.length > 0
      ? await db
          .select({
            id: opcionesRespuesta.id,
            preguntaId: opcionesRespuesta.preguntaId,
            texto: opcionesRespuesta.texto,
            esCorrecta: opcionesRespuesta.esCorrecta,
          })
          .from(opcionesRespuesta)
          .where(inArray(opcionesRespuesta.preguntaId, failedQIds))
      : [];

  const optTextById = new Map<string, string>();
  const correctByQId = new Map<string, string>();
  for (const opt of failedOptionRows) {
    optTextById.set(opt.id, opt.texto);
    if (opt.esCorrecta) {
      correctByQId.set(opt.preguntaId, opt.texto);
    }
  }

  const preguntasMasFalladas: StudentFailedQuestionSummary[] = topFailed.map(
    (item) => ({
      preguntaId: item.preguntaId,
      evaluacionId: item.evaluacionId,
      evaluacionTitulo: item.evaluacionTitulo,
      orden: item.orden,
      enunciado: item.enunciado,
      vecesFallada: item.vecesFallada,
      ultimoFalloEn: item.ultimoFalloEn,
      ultimaOpcionMarcada: item.ultimaOpcionId
        ? (optTextById.get(item.ultimaOpcionId) ?? null)
        : null,
      opcionCorrecta: correctByQId.get(item.preguntaId) ?? null,
    }),
  );

  // Enrolled blocks list
  const enrolledSet = new Set(enrolledRows.map((r) => r.bloqueId));
  const bloquesMatriculados = student.accesoCursosRestringido
    ? allBloques
        .filter((b) => enrolledSet.has(b.id))
        .map((b) => b.tituloVisible)
    : allBloques.map((b) => b.tituloVisible);

  const totalSlots = totalAciertos + totalFallos + totalBlancas;

  return {
    alumno: {
      perfilId: student.id,
      nombre: student.nombre,
      email: student.email,
      dni: student.dni,
      activo: student.activo,
      politicaAceptada: student.politicaAceptada,
      enLinea,
      ultimoAccesoEn,
      inactivoMas7Dias:
        student.activo &&
        (ultimoAccesoEn === null ||
          ultimoAccesoEn.getTime() < inactivityCutoff),
      minutosEstudioTotales: Math.round(totalStudyMs / 60_000),
      totalSesionesEstudio: studySessions.length,
      accesoCursosRestringido: student.accesoCursosRestringido,
      bloquesMatriculados,
    },
    resumenEvaluaciones: {
      intentosCompletados: scores.length,
      testsDistintosCompletados: distinctCompletedEvals.size,
      intentosEnCurso,
      intentosCongelados,
      notaMediaSobre10:
        scores.length > 0
          ? roundTwo(scores.reduce((a, b) => a + b, 0) / scores.length)
          : null,
      mejorNotaSobre10: scores.length > 0 ? Math.max(...scores) : null,
      totalAciertos,
      totalFallos,
      totalBlancas,
      tasaAciertoPorcentaje:
        totalSlots > 0 ? roundTwo((totalAciertos / totalSlots) * 100) : null,
    },
    rendimientoPorBloque,
    intentos,
    preguntasMasFalladas,
    sesionesEstudioRecientes,
  };
}
