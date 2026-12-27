import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";
import { calculateEvaluationScore } from "@/lib/evaluation/scoring";

type Db = DatabaseConnection["db"];

function assertTeacher(actor: ActorContext): void {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface FailedQuestionStudentDetail {
  perfilId: string;
  nombre: string;
  email: string;
  vecesFallada: number;
  ultimaOpcionMarcada: string | null;
  ultimoFalloEn: Date;
}

export interface EvaluationResultsSummaryItem {
  id: string;
  slug: string;
  tipo: TipoEvaluacion;
  tituloVisible: string;
  bloqueTitulo: string | null;
  temaTitulo: string | null;
  estadoVisibilidad: string;
  totalPreguntas: number;
  intentosCompletados: number;
  intentosEnCurso: number;
  intentosCongelados: number;
  alumnosDistintos: number;
  notaMediaSobre10: number | null;
  notaMaxSobre10: number | null;
  notaMinSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  totalBlancas: number;
  tasaAciertoPorcentaje: number | null;
  ultimoIntentoEn: Date | null;
  preguntaMasFallada: {
    preguntaId: string;
    orden: number;
    enunciado: string;
    totalFallos: number;
  } | null;
}

export interface GlobalFailedQuestionItem {
  preguntaId: string;
  evaluacionId: string;
  evaluacionTitulo: string;
  orden: number;
  enunciado: string;
  opcionCorrecta: string | null;
  totalFallos: number;
  totalAciertos: number;
  totalIntentosPregunta: number;
  tasaFalloPorcentaje: number;
  alumnosQueFallaron: FailedQuestionStudentDetail[];
}

export interface TeacherResultsOverview {
  resumenGlobal: {
    totalEvaluaciones: number;
    evaluacionesConIntentos: number;
    intentosCompletados: number;
    alumnosConIntentos: number;
    notaMediaSobre10: number | null;
    tasaAciertoGlobal: number | null;
    totalAciertos: number;
    totalFallos: number;
    totalBlancas: number;
  };
  evaluaciones: EvaluationResultsSummaryItem[];
  preguntasMasFalladasGlobal: GlobalFailedQuestionItem[];
}

export interface QuestionAnalysisItem {
  preguntaId: string;
  orden: number;
  enunciado: string;
  explicacion: string | null;
  referenciaLegal: string | null;
  opcionCorrecta: string | null;
  aciertos: number;
  fallos: number;
  blancas: number;
  totalIntentos: number;
  tasaAciertoPorcentaje: number | null;
  tasaFalloPorcentaje: number | null;
  alumnosQueFallaron: FailedQuestionStudentDetail[];
  alumnosQueAcertaron: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesAcertada: number;
  }>;
}

export interface EvaluationStudentAttemptRow {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  estado: "en_curso" | "completada" | "congelada";
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number | null;
  porcentajeAciertos: number | null;
  motivoCongelacion: string | null;
  inicioEn: Date;
  finEn: Date | null;
}

export interface EvaluationStudentSummaryRow {
  perfilId: string;
  nombre: string;
  email: string;
  intentosCompletados: number;
  mejorNotaSobre10: number | null;
  ultimaNotaSobre10: number | null;
  notaMediaSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  ultimoIntentoEn: Date;
}

export interface EvaluationInternalResults {
  evaluacion: {
    id: string;
    slug: string;
    tipo: TipoEvaluacion;
    tituloVisible: string;
    estadoVisibilidad: string;
    totalPreguntas: number;
  };
  resumen: {
    intentosCompletados: number;
    intentosEnCurso: number;
    intentosCongelados: number;
    alumnosDistintos: number;
    notaMediaSobre10: number | null;
    notaMaxSobre10: number | null;
    notaMinSobre10: number | null;
    totalAciertos: number;
    totalFallos: number;
    totalBlancas: number;
    tasaAciertoPorcentaje: number | null;
  };
  preguntasAnalisis: QuestionAnalysisItem[];
  intentosAlumnos: EvaluationStudentAttemptRow[];
  resumenPorAlumno: EvaluationStudentSummaryRow[];
}

/**
 * Computes global and per-test evaluation analytics strictly over student attempts
 * (excluding teacher practice runs).
 */
export async function getTeacherResultsOverview(
  db: Db,
  actor: ActorContext,
): Promise<TeacherResultsOverview> {
  assertTeacher(actor);

  const [evalRows, questionCounts, studentSessions, completedAnswers] =
    await Promise.all([
      db
        .select({
          id: evaluaciones.id,
          slug: evaluaciones.slug,
          tipo: evaluaciones.tipo,
          tituloVisible: evaluaciones.tituloVisible,
          estadoVisibilidad: evaluaciones.estadoVisibilidad,
          creadoEn: evaluaciones.creadoEn,
          bloqueTituloDirecto: bloques.tituloVisible,
          temaTitulo: temas.tituloVisible,
        })
        .from(evaluaciones)
        .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
        .leftJoin(subtemas, eq(subtemas.id, evaluaciones.subtemaId))
        .leftJoin(temas, eq(temas.id, subtemas.temaId))
        .orderBy(asc(evaluaciones.tituloVisible)),
      db
        .select({
          evaluacionId: preguntas.evaluacionId,
          total: count(),
        })
        .from(preguntas)
        .groupBy(preguntas.evaluacionId),
      db
        .select({
          id: sesionesEvaluacion.id,
          perfilId: sesionesEvaluacion.perfilId,
          evaluacionId: sesionesEvaluacion.evaluacionId,
          estado: sesionesEvaluacion.estado,
          aciertos: sesionesEvaluacion.aciertos,
          fallos: sesionesEvaluacion.fallos,
          blancas: sesionesEvaluacion.blancas,
          inicioEn: sesionesEvaluacion.inicioEn,
          finEn: sesionesEvaluacion.finEn,
        })
        .from(sesionesEvaluacion)
        .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
        .where(eq(perfiles.rol, "alumno")),
      db
        .select({
          preguntaId: respuestasEvaluacion.preguntaId,
          evaluacionId: preguntas.evaluacionId,
          evaluacionTitulo: evaluaciones.tituloVisible,
          orden: preguntas.orden,
          enunciado: preguntas.enunciado,
          opcionId: respuestasEvaluacion.opcionId,
          esCorrecta: respuestasEvaluacion.esCorrecta,
          respondidoEn: respuestasEvaluacion.respondidoEn,
          perfilId: perfiles.id,
          alumnoNombre: perfiles.nombre,
          alumnoEmail: perfiles.email,
        })
        .from(respuestasEvaluacion)
        .innerJoin(
          sesionesEvaluacion,
          eq(sesionesEvaluacion.id, respuestasEvaluacion.sesionId),
        )
        .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
        .innerJoin(preguntas, eq(preguntas.id, respuestasEvaluacion.preguntaId))
        .innerJoin(evaluaciones, eq(evaluaciones.id, preguntas.evaluacionId))
        .where(
          and(
            eq(sesionesEvaluacion.estado, "completada"),
            eq(perfiles.rol, "alumno"),
          ),
        )
        .orderBy(desc(respuestasEvaluacion.respondidoEn)),
    ]);

  const totalQuestionsByEval = new Map<string, number>();
  for (const row of questionCounts) {
    totalQuestionsByEval.set(row.evaluacionId, Number(row.total));
  }

  // Aggregate per-question hits and misses across completed student attempts
  interface QuestionAgg {
    preguntaId: string;
    evaluacionId: string;
    evaluacionTitulo: string;
    orden: number;
    enunciado: string;
    totalFallos: number;
    totalAciertos: number;
    studentsFailed: Map<
      string,
      {
        perfilId: string;
        nombre: string;
        email: string;
        vecesFallada: number;
        ultimaOpcionId: string | null;
        ultimoFalloEn: Date;
      }
    >;
  }

  const questionAggMap = new Map<string, QuestionAgg>();
  for (const ans of completedAnswers) {
    if (ans.opcionId === null) continue;
    let agg = questionAggMap.get(ans.preguntaId);
    if (!agg) {
      agg = {
        preguntaId: ans.preguntaId,
        evaluacionId: ans.evaluacionId,
        evaluacionTitulo: ans.evaluacionTitulo,
        orden: ans.orden,
        enunciado: ans.enunciado,
        totalFallos: 0,
        totalAciertos: 0,
        studentsFailed: new Map(),
      };
      questionAggMap.set(ans.preguntaId, agg);
    }

    if (ans.esCorrecta) {
      agg.totalAciertos += 1;
    } else {
      agg.totalFallos += 1;
      const existingStudent = agg.studentsFailed.get(ans.perfilId);
      if (!existingStudent) {
        agg.studentsFailed.set(ans.perfilId, {
          perfilId: ans.perfilId,
          nombre: ans.alumnoNombre,
          email: ans.alumnoEmail,
          vecesFallada: 1,
          ultimaOpcionId: ans.opcionId,
          ultimoFalloEn: ans.respondidoEn,
        });
      } else {
        existingStudent.vecesFallada += 1;
        if (
          ans.respondidoEn.getTime() > existingStudent.ultimoFalloEn.getTime()
        ) {
          existingStudent.ultimoFalloEn = ans.respondidoEn;
          existingStudent.ultimaOpcionId = ans.opcionId;
        }
      }
    }
  }

  // Most-failed question per evaluation
  const mostFailedByEval = new Map<
    string,
    { preguntaId: string; orden: number; enunciado: string; totalFallos: number }
  >();
  for (const agg of questionAggMap.values()) {
    if (agg.totalFallos === 0) continue;
    const prev = mostFailedByEval.get(agg.evaluacionId);
    if (
      !prev ||
      agg.totalFallos > prev.totalFallos ||
      (agg.totalFallos === prev.totalFallos && agg.orden < prev.orden)
    ) {
      mostFailedByEval.set(agg.evaluacionId, {
        preguntaId: agg.preguntaId,
        orden: agg.orden,
        enunciado: agg.enunciado,
        totalFallos: agg.totalFallos,
      });
    }
  }

  // Top 30 most-failed questions globally with option text lookup
  const topFailedQuestions = [...questionAggMap.values()]
    .filter((agg) => agg.totalFallos > 0)
    .sort((a, b) => {
      if (b.totalFallos !== a.totalFallos) {
        return b.totalFallos - a.totalFallos;
      }
      return b.studentsFailed.size - a.studentsFailed.size;
    })
    .slice(0, 30);

  const topQuestionIds = topFailedQuestions.map((q) => q.preguntaId);
  const optionRows =
    topQuestionIds.length > 0
      ? await db
          .select({
            id: opcionesRespuesta.id,
            preguntaId: opcionesRespuesta.preguntaId,
            texto: opcionesRespuesta.texto,
            esCorrecta: opcionesRespuesta.esCorrecta,
          })
          .from(opcionesRespuesta)
          .where(inArray(opcionesRespuesta.preguntaId, topQuestionIds))
      : [];

  const optionTextById = new Map<string, string>();
  const correctTextByQuestion = new Map<string, string>();
  for (const opt of optionRows) {
    optionTextById.set(opt.id, opt.texto);
    if (opt.esCorrecta) {
      correctTextByQuestion.set(opt.preguntaId, opt.texto);
    }
  }

  const preguntasMasFalladasGlobal: GlobalFailedQuestionItem[] =
    topFailedQuestions.map((q) => {
      const totalIntentosPregunta = q.totalFallos + q.totalAciertos;
      const alumnosQueFallaron: FailedQuestionStudentDetail[] = [
        ...q.studentsFailed.values(),
      ]
        .sort((a, b) => {
          if (b.vecesFallada !== a.vecesFallada) {
            return b.vecesFallada - a.vecesFallada;
          }
          return a.nombre.localeCompare(b.nombre, "es");
        })
        .map((st) => ({
          perfilId: st.perfilId,
          nombre: st.nombre,
          email: st.email,
          vecesFallada: st.vecesFallada,
          ultimaOpcionMarcada: st.ultimaOpcionId
            ? (optionTextById.get(st.ultimaOpcionId) ?? null)
            : null,
          ultimoFalloEn: st.ultimoFalloEn,
        }));

      return {
        preguntaId: q.preguntaId,
        evaluacionId: q.evaluacionId,
        evaluacionTitulo: q.evaluacionTitulo,
        orden: q.orden,
        enunciado: q.enunciado,
        opcionCorrecta: correctTextByQuestion.get(q.preguntaId) ?? null,
        totalFallos: q.totalFallos,
        totalAciertos: q.totalAciertos,
        totalIntentosPregunta,
        tasaFalloPorcentaje:
          totalIntentosPregunta > 0
            ? roundTwo((q.totalFallos / totalIntentosPregunta) * 100)
            : 0,
        alumnosQueFallaron,
      };
    });

  // Group sessions by evaluation
  const sessionsByEval = new Map<string, Array<(typeof studentSessions)[number]>>();
  const allStudentsWithCompleted = new Set<string>();
  let globalCompletedCount = 0;
  let globalScoreSum = 0;
  let globalAciertos = 0;
  let globalFallos = 0;
  let globalBlancas = 0;

  for (const s of studentSessions) {
    const list = sessionsByEval.get(s.evaluacionId) ?? [];
    list.push(s);
    sessionsByEval.set(s.evaluacionId, list);
  }

  const evaluacionesSummary: EvaluationResultsSummaryItem[] = evalRows.map(
    (ev) => {
      const totalPreguntas = totalQuestionsByEval.get(ev.id) ?? 0;
      const sessions = sessionsByEval.get(ev.id) ?? [];

      let intentosCompletados = 0;
      let intentosEnCurso = 0;
      let intentosCongelados = 0;
      const distinctStudents = new Set<string>();
      const scores: number[] = [];
      let totalAciertos = 0;
      let totalFallos = 0;
      let totalBlancas = 0;
      let ultimoIntentoEn: Date | null = null;

      for (const s of sessions) {
        if (!ultimoIntentoEn || s.inicioEn.getTime() > ultimoIntentoEn.getTime()) {
          ultimoIntentoEn = s.inicioEn;
        }

        if (s.estado === "completada") {
          intentosCompletados += 1;
          distinctStudents.add(s.perfilId);
          allStudentsWithCompleted.add(s.perfilId);
          totalAciertos += s.aciertos;
          totalFallos += s.fallos;
          totalBlancas += s.blancas;

          const sc = calculateEvaluationScore({
            totalPreguntas,
            aciertos: s.aciertos,
            fallos: s.fallos,
          });
          scores.push(sc.notaSobre10);

          globalCompletedCount += 1;
          globalScoreSum += sc.notaSobre10;
          globalAciertos += s.aciertos;
          globalFallos += s.fallos;
          globalBlancas += s.blancas;
        } else if (s.estado === "en_curso") {
          intentosEnCurso += 1;
        } else if (s.estado === "congelada") {
          intentosCongelados += 1;
        }
      }

      const totalSlots = totalAciertos + totalFallos + totalBlancas;
      const notaMediaSobre10 =
        scores.length > 0
          ? roundTwo(scores.reduce((acc, v) => acc + v, 0) / scores.length)
          : null;

      return {
        id: ev.id,
        slug: ev.slug,
        tipo: ev.tipo,
        tituloVisible: ev.tituloVisible,
        bloqueTitulo: ev.bloqueTituloDirecto ?? null,
        temaTitulo: ev.temaTitulo ?? null,
        estadoVisibilidad: ev.estadoVisibilidad,
        totalPreguntas,
        intentosCompletados,
        intentosEnCurso,
        intentosCongelados,
        alumnosDistintos: distinctStudents.size,
        notaMediaSobre10,
        notaMaxSobre10: scores.length > 0 ? Math.max(...scores) : null,
        notaMinSobre10: scores.length > 0 ? Math.min(...scores) : null,
        totalAciertos,
        totalFallos,
        totalBlancas,
        tasaAciertoPorcentaje:
          totalSlots > 0 ? roundTwo((totalAciertos / totalSlots) * 100) : null,
        ultimoIntentoEn,
        preguntaMasFallada: mostFailedByEval.get(ev.id) ?? null,
      };
    },
  );

  // Sort evaluations with activity first (by completed attempts desc, then title)
  evaluacionesSummary.sort((a, b) => {
    if (b.intentosCompletados !== a.intentosCompletados) {
      return b.intentosCompletados - a.intentosCompletados;
    }
    return a.tituloVisible.localeCompare(b.tituloVisible, "es");
  });

  const globalTotalSlots = globalAciertos + globalFallos + globalBlancas;

  return {
    resumenGlobal: {
      totalEvaluaciones: evalRows.length,
      evaluacionesConIntentos: evaluacionesSummary.filter(
        (e) => e.intentosCompletados > 0,
      ).length,
      intentosCompletados: globalCompletedCount,
      alumnosConIntentos: allStudentsWithCompleted.size,
      notaMediaSobre10:
        globalCompletedCount > 0
          ? roundTwo(globalScoreSum / globalCompletedCount)
          : null,
      tasaAciertoGlobal:
        globalTotalSlots > 0
          ? roundTwo((globalAciertos / globalTotalSlots) * 100)
          : null,
      totalAciertos: globalAciertos,
      totalFallos: globalFallos,
      totalBlancas: globalBlancas,
    },
    evaluaciones: evaluacionesSummary,
    preguntasMasFalladasGlobal,
  };
}

/**
 * Computes full internal results for a single evaluation: summary KPIs,
 * per-question hit/miss breakdown with exact students who failed/passed each
 * question, per-student summary, and individual attempt history.
 * Strictly filters student attempts (excludes teacher practice runs).
 */
export async function getEvaluationInternalResults(
  db: Db,
  actor: ActorContext,
  evaluacionId: string,
): Promise<EvaluationInternalResults | null> {
  assertTeacher(actor);

  const [ev] = await db
    .select()
    .from(evaluaciones)
    .where(eq(evaluaciones.id, evaluacionId))
    .limit(1);

  if (!ev) {
    return null;
  }

  const [questionRows, studentSessions] = await Promise.all([
    db
      .select()
      .from(preguntas)
      .where(eq(preguntas.evaluacionId, ev.id))
      .orderBy(asc(preguntas.orden)),
    db
      .select({
        sesionId: sesionesEvaluacion.id,
        perfilId: perfiles.id,
        alumnoNombre: perfiles.nombre,
        alumnoEmail: perfiles.email,
        estado: sesionesEvaluacion.estado,
        aciertos: sesionesEvaluacion.aciertos,
        fallos: sesionesEvaluacion.fallos,
        blancas: sesionesEvaluacion.blancas,
        motivoCongelacion: sesionesEvaluacion.motivoCongelacion,
        inicioEn: sesionesEvaluacion.inicioEn,
        finEn: sesionesEvaluacion.finEn,
      })
      .from(sesionesEvaluacion)
      .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
      .where(
        and(
          eq(sesionesEvaluacion.evaluacionId, ev.id),
          eq(perfiles.rol, "alumno"),
        ),
      )
      .orderBy(desc(sesionesEvaluacion.inicioEn)),
  ]);

  const totalPreguntas = questionRows.length;
  const questionIds = questionRows.map((q) => q.id);
  const completedSessions = studentSessions.filter(
    (s) => s.estado === "completada",
  );
  const completedSessionIds = completedSessions.map((s) => s.sesionId);

  const [optionRows, answerRows] = await Promise.all([
    questionIds.length > 0
      ? db
          .select()
          .from(opcionesRespuesta)
          .where(inArray(opcionesRespuesta.preguntaId, questionIds))
          .orderBy(asc(opcionesRespuesta.orden))
      : Promise.resolve([]),
    completedSessionIds.length > 0
      ? db
          .select({
            sesionId: respuestasEvaluacion.sesionId,
            preguntaId: respuestasEvaluacion.preguntaId,
            opcionId: respuestasEvaluacion.opcionId,
            esCorrecta: respuestasEvaluacion.esCorrecta,
            respondidoEn: respuestasEvaluacion.respondidoEn,
          })
          .from(respuestasEvaluacion)
          .where(inArray(respuestasEvaluacion.sesionId, completedSessionIds))
          .orderBy(desc(respuestasEvaluacion.respondidoEn))
      : Promise.resolve([]),
  ]);

  const optionTextById = new Map<string, string>();
  const correctTextByQuestion = new Map<string, string>();
  for (const opt of optionRows) {
    optionTextById.set(opt.id, opt.texto);
    if (opt.esCorrecta) {
      correctTextByQuestion.set(opt.preguntaId, opt.texto);
    }
  }

  const sessionById = new Map(
    completedSessions.map((s) => [s.sesionId, s]),
  );

  // Build per-question stats from completed sessions
  const answersByQuestion = new Map<
    string,
    Array<(typeof answerRows)[number]>
  >();
  for (const ans of answerRows) {
    const list = answersByQuestion.get(ans.preguntaId) ?? [];
    list.push(ans);
    answersByQuestion.set(ans.preguntaId, list);
  }

  const totalCompleted = completedSessions.length;
  const preguntasAnalisis: QuestionAnalysisItem[] = questionRows.map((q) => {
    const qAnswers = answersByQuestion.get(q.id) ?? [];
    let aciertos = 0;
    let fallos = 0;

    const failedMap = new Map<
      string,
      {
        perfilId: string;
        nombre: string;
        email: string;
        vecesFallada: number;
        ultimaOpcionMarcada: string | null;
        ultimoFalloEn: Date;
      }
    >();
    const passedMap = new Map<
      string,
      { perfilId: string; nombre: string; email: string; vecesAcertada: number }
    >();

    for (const ans of qAnswers) {
      if (ans.opcionId === null) continue;
      const sess = sessionById.get(ans.sesionId);
      if (!sess) continue;

      if (ans.esCorrecta) {
        aciertos += 1;
        const existing = passedMap.get(sess.perfilId);
        if (!existing) {
          passedMap.set(sess.perfilId, {
            perfilId: sess.perfilId,
            nombre: sess.alumnoNombre,
            email: sess.alumnoEmail,
            vecesAcertada: 1,
          });
        } else {
          existing.vecesAcertada += 1;
        }
      } else {
        fallos += 1;
        const existing = failedMap.get(sess.perfilId);
        const optText = optionTextById.get(ans.opcionId) ?? null;
        if (!existing) {
          failedMap.set(sess.perfilId, {
            perfilId: sess.perfilId,
            nombre: sess.alumnoNombre,
            email: sess.alumnoEmail,
            vecesFallada: 1,
            ultimaOpcionMarcada: optText,
            ultimoFalloEn: ans.respondidoEn,
          });
        } else {
          existing.vecesFallada += 1;
          if (ans.respondidoEn.getTime() > existing.ultimoFalloEn.getTime()) {
            existing.ultimoFalloEn = ans.respondidoEn;
            existing.ultimaOpcionMarcada = optText;
          }
        }
      }
    }

    const blancas = Math.max(0, totalCompleted - aciertos - fallos);

    return {
      preguntaId: q.id,
      orden: q.orden,
      enunciado: q.enunciado,
      explicacion: q.explicacion,
      referenciaLegal: q.referenciaLegal,
      opcionCorrecta: correctTextByQuestion.get(q.id) ?? null,
      aciertos,
      fallos,
      blancas,
      totalIntentos: totalCompleted,
      tasaAciertoPorcentaje:
        totalCompleted > 0 ? roundTwo((aciertos / totalCompleted) * 100) : null,
      tasaFalloPorcentaje:
        totalCompleted > 0 ? roundTwo((fallos / totalCompleted) * 100) : null,
      alumnosQueFallaron: [...failedMap.values()].sort((a, b) => {
        if (b.vecesFallada !== a.vecesFallada) {
          return b.vecesFallada - a.vecesFallada;
        }
        return a.nombre.localeCompare(b.nombre, "es");
      }),
      alumnosQueAcertaron: [...passedMap.values()].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, "es"),
      ),
    };
  });

  // Per-attempt rows & per-student aggregation
  const distinctStudents = new Set<string>();
  const scores: number[] = [];
  let totalAciertos = 0;
  let totalFallos = 0;
  let totalBlancas = 0;
  let intentosEnCurso = 0;
  let intentosCongelados = 0;

  const perStudentMap = new Map<
    string,
    {
      perfilId: string;
      nombre: string;
      email: string;
      scores: number[];
      ultimaNotaSobre10: number | null;
      totalAciertos: number;
      totalFallos: number;
      ultimoIntentoEn: Date;
    }
  >();

  const intentosAlumnos: EvaluationStudentAttemptRow[] = studentSessions.map(
    (s) => {
      const score =
        s.estado === "completada"
          ? calculateEvaluationScore({
              totalPreguntas,
              aciertos: s.aciertos,
              fallos: s.fallos,
            })
          : null;

      if (s.estado === "completada" && score) {
        distinctStudents.add(s.perfilId);
        scores.push(score.notaSobre10);
        totalAciertos += s.aciertos;
        totalFallos += s.fallos;
        totalBlancas += s.blancas;

        const existing = perStudentMap.get(s.perfilId);
        if (!existing) {
          // studentSessions is already ordered by desc(inicioEn), so first seen is latest
          perStudentMap.set(s.perfilId, {
            perfilId: s.perfilId,
            nombre: s.alumnoNombre,
            email: s.alumnoEmail,
            scores: [score.notaSobre10],
            ultimaNotaSobre10: score.notaSobre10,
            totalAciertos: s.aciertos,
            totalFallos: s.fallos,
            ultimoIntentoEn: s.inicioEn,
          });
        } else {
          existing.scores.push(score.notaSobre10);
          existing.totalAciertos += s.aciertos;
          existing.totalFallos += s.fallos;
        }
      } else if (s.estado === "en_curso") {
        intentosEnCurso += 1;
      } else if (s.estado === "congelada") {
        intentosCongelados += 1;
      }

      return {
        sesionId: s.sesionId,
        perfilId: s.perfilId,
        alumnoNombre: s.alumnoNombre,
        alumnoEmail: s.alumnoEmail,
        estado: s.estado,
        aciertos: s.aciertos,
        fallos: s.fallos,
        blancas: s.blancas,
        notaSobre10: score ? score.notaSobre10 : null,
        porcentajeAciertos: score ? score.porcentajeAciertos : null,
        motivoCongelacion: s.motivoCongelacion,
        inicioEn: s.inicioEn,
        finEn: s.finEn,
      };
    },
  );

  const resumenPorAlumno: EvaluationStudentSummaryRow[] = [
    ...perStudentMap.values(),
  ]
    .map((st) => ({
      perfilId: st.perfilId,
      nombre: st.nombre,
      email: st.email,
      intentosCompletados: st.scores.length,
      mejorNotaSobre10: st.scores.length > 0 ? Math.max(...st.scores) : null,
      ultimaNotaSobre10: st.ultimaNotaSobre10,
      notaMediaSobre10:
        st.scores.length > 0
          ? roundTwo(st.scores.reduce((a, b) => a + b, 0) / st.scores.length)
          : null,
      totalAciertos: st.totalAciertos,
      totalFallos: st.totalFallos,
      ultimoIntentoEn: st.ultimoIntentoEn,
    }))
    .sort((a, b) => (b.notaMediaSobre10 ?? -1) - (a.notaMediaSobre10 ?? -1));

  const totalSlots = totalAciertos + totalFallos + totalBlancas;

  return {
    evaluacion: {
      id: ev.id,
      slug: ev.slug,
      tipo: ev.tipo,
      tituloVisible: ev.tituloVisible,
      estadoVisibilidad: ev.estadoVisibilidad,
      totalPreguntas,
    },
    resumen: {
      intentosCompletados: totalCompleted,
      intentosEnCurso,
      intentosCongelados,
      alumnosDistintos: distinctStudents.size,
      notaMediaSobre10:
        scores.length > 0
          ? roundTwo(scores.reduce((a, b) => a + b, 0) / scores.length)
          : null,
      notaMaxSobre10: scores.length > 0 ? Math.max(...scores) : null,
      notaMinSobre10: scores.length > 0 ? Math.min(...scores) : null,
      totalAciertos,
      totalFallos,
      totalBlancas,
      tasaAciertoPorcentaje:
        totalSlots > 0 ? roundTwo((totalAciertos / totalSlots) * 100) : null,
    },
    preguntasAnalisis,
    intentosAlumnos,
    resumenPorAlumno,
  };
}
