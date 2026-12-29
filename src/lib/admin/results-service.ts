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
import {
  calculateEvaluationScore,
  resolveModalidadExamen,
  type CuerpoOposicion,
} from "@/lib/evaluation/scoring";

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
  bloqueId: string | null;
  bloqueOrden: number;
  bloqueTitulo: string;
  temaId: string | null;
  temaOrden: number;
  temaNumero: number | null;
  temaTitulo: string | null;
  esRepaso: boolean;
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

export interface ResultsStudentOption {
  perfilId: string;
  nombre: string;
  email: string;
}

export interface AnalyticsAttemptPoint {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  cuerpoOposicion: CuerpoOposicion;
  evaluacionId: string;
  evaluacionTitulo: string;
  evaluacionTipo: TipoEvaluacion;
  bloqueId: string | null;
  bloqueTitulo: string;
  temaId: string | null;
  temaTitulo: string;
  esRepaso: boolean;
  totalPreguntas: number;
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number;
  puntuacionOficial: number;
  puntuacionMaxima: number;
  porcentajeAciertos: number;
  fechaEn: Date;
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
  alumnos: ResultsStudentOption[];
  evaluaciones: EvaluationResultsSummaryItem[];
  intentosDataset: AnalyticsAttemptPoint[];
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
  cuerpoOposicion: CuerpoOposicion;
  estado: "en_curso" | "completada" | "congelada";
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number | null;
  puntuacionOficial: number | null;
  puntuacionMaxima: number | null;
  etiquetaBaremo: string | null;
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
 * Computes global, hierarchical (Bloque -> Tema -> Repaso -> Test), and
 * interactive-chart evaluation analytics strictly over student attempts
 * (excluding teacher practice runs).
 */
export async function getTeacherResultsOverview(
  db: Db,
  actor: ActorContext,
): Promise<TeacherResultsOverview> {
  assertTeacher(actor);

  const [
    allBloques,
    allStudents,
    evalRows,
    questionCounts,
    studentSessions,
    wrongAnswers,
  ] = await Promise.all([
    db
      .select({
        id: bloques.id,
        slug: bloques.slug,
        orden: bloques.orden,
        tituloVisible: bloques.tituloVisible,
      })
      .from(bloques)
      .orderBy(asc(bloques.orden)),
    db
      .select({
        perfilId: perfiles.id,
        nombre: perfiles.nombre,
        email: perfiles.email,
      })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "alumno"), eq(perfiles.activo, true)))
      .orderBy(asc(perfiles.nombre)),
    db
      .select({
        id: evaluaciones.id,
        slug: evaluaciones.slug,
        tipo: evaluaciones.tipo,
        tituloVisible: evaluaciones.tituloVisible,
        estadoVisibilidad: evaluaciones.estadoVisibilidad,
        bloqueIdDirecto: evaluaciones.bloqueId,
        temaId: temas.id,
        temaBloqueId: temas.bloqueId,
        temaOrden: temas.orden,
        temaNumero: temas.numeroTema,
        temaTitulo: temas.tituloVisible,
      })
      .from(evaluaciones)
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
        alumnoNombre: perfiles.nombre,
        alumnoEmail: perfiles.email,
        cuerpoOposicion: perfiles.cuerpoOposicion,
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
      .where(eq(perfiles.rol, "alumno"))
      .orderBy(asc(sesionesEvaluacion.inicioEn)),
    db
      .select({
        preguntaId: respuestasEvaluacion.preguntaId,
        evaluacionId: preguntas.evaluacionId,
        orden: preguntas.orden,
        enunciado: preguntas.enunciado,
        opcionId: respuestasEvaluacion.opcionId,
      })
      .from(respuestasEvaluacion)
      .innerJoin(
        sesionesEvaluacion,
        eq(sesionesEvaluacion.id, respuestasEvaluacion.sesionId),
      )
      .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
      .innerJoin(preguntas, eq(preguntas.id, respuestasEvaluacion.preguntaId))
      .where(
        and(
          eq(sesionesEvaluacion.estado, "completada"),
          eq(perfiles.rol, "alumno"),
          eq(respuestasEvaluacion.esCorrecta, false),
        ),
      ),
  ]);

  const bloqueById = new Map(allBloques.map((b) => [b.id, b]));

  const totalQuestionsByEval = new Map<string, number>();
  for (const row of questionCounts) {
    totalQuestionsByEval.set(row.evaluacionId, Number(row.total));
  }

  // Count misses per question to compute most-failed question per evaluation
  const missCountByQuestion = new Map<
    string,
    { preguntaId: string; evaluacionId: string; orden: number; enunciado: string; totalFallos: number }
  >();
  for (const ans of wrongAnswers) {
    if (ans.opcionId === null) continue;
    const existing = missCountByQuestion.get(ans.preguntaId);
    if (!existing) {
      missCountByQuestion.set(ans.preguntaId, {
        preguntaId: ans.preguntaId,
        evaluacionId: ans.evaluacionId,
        orden: ans.orden,
        enunciado: ans.enunciado,
        totalFallos: 1,
      });
    } else {
      existing.totalFallos += 1;
    }
  }

  const mostFailedByEval = new Map<
    string,
    { preguntaId: string; orden: number; enunciado: string; totalFallos: number }
  >();
  for (const agg of missCountByQuestion.values()) {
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

  // Group sessions by evaluation
  const sessionsByEval = new Map<
    string,
    Array<(typeof studentSessions)[number]>
  >();
  for (const s of studentSessions) {
    const list = sessionsByEval.get(s.evaluacionId) ?? [];
    list.push(s);
    sessionsByEval.set(s.evaluacionId, list);
  }

  // Also ensure any student who has historical attempts (even if later inactive) appears in filter options
  const studentMap = new Map<string, ResultsStudentOption>(
    allStudents.map((st) => [st.perfilId, st]),
  );

  const allStudentsWithCompleted = new Set<string>();
  let globalCompletedCount = 0;
  let globalScoreSum = 0;
  let globalAciertos = 0;
  let globalFallos = 0;
  let globalBlancas = 0;

  const evalMetaById = new Map<
    string,
    {
      tituloVisible: string;
      tipo: TipoEvaluacion;
      bloqueId: string | null;
      bloqueTitulo: string;
      temaId: string | null;
      temaTitulo: string;
      esRepaso: boolean;
      totalPreguntas: number;
    }
  >();

  const evaluacionesSummary: EvaluationResultsSummaryItem[] = evalRows.map(
    (ev) => {
      const totalPreguntas = totalQuestionsByEval.get(ev.id) ?? 0;
      const effectiveBloqueId = ev.temaBloqueId ?? ev.bloqueIdDirecto ?? null;
      const bloque = effectiveBloqueId
        ? (bloqueById.get(effectiveBloqueId) ?? null)
        : null;
      const bloqueTitulo = bloque?.tituloVisible ?? "Otros / Sin categoría";
      const bloqueOrden = bloque?.orden ?? 9999;

      const normalizedTema = ev.temaTitulo?.trim().toLowerCase() ?? "";
      const isSyntheticFormularios = normalizedTema === "formularios";
      const esRepaso =
        ev.tipo === "test_repaso" || normalizedTema === "repaso";

      const resolvedTemaTitulo = isSyntheticFormularios
        ? null
        : (ev.temaTitulo ?? (esRepaso ? "Repaso" : null));

      evalMetaById.set(ev.id, {
        tituloVisible: ev.tituloVisible,
        tipo: ev.tipo,
        bloqueId: effectiveBloqueId,
        bloqueTitulo,
        temaId: isSyntheticFormularios ? null : (ev.temaId ?? null),
        temaTitulo: resolvedTemaTitulo ?? bloqueTitulo,
        esRepaso,
        totalPreguntas,
      });

      const sessions = sessionsByEval.get(ev.id) ?? [];

      let intentosCompletados = 0;
      let intentosEnCurso = 0;
      let intentosCongelados = 0;
      const distinctStudents = new Set<string>();
      const modalidad = resolveModalidadExamen({
        tipo: ev.tipo,
        bloqueSlug: bloque?.slug,
        bloqueTitulo: bloque?.tituloVisible,
        evaluacionSlug: ev.slug,
      });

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
            cuerpo: s.cuerpoOposicion,
            modalidad,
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
        bloqueId: effectiveBloqueId,
        bloqueOrden,
        bloqueTitulo,
        temaId: isSyntheticFormularios ? null : (ev.temaId ?? null),
        temaOrden: esRepaso ? 9999 : (ev.temaOrden ?? 9998),
        temaNumero: ev.temaNumero ?? null,
        temaTitulo: resolvedTemaTitulo,
        esRepaso,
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

  // Build chronological dataset of completed student attempts for dynamic interactive charts
  const intentosDataset: AnalyticsAttemptPoint[] = [];
  for (const s of studentSessions) {
    if (s.estado !== "completada") continue;
    const meta = evalMetaById.get(s.evaluacionId);
    if (!meta) continue;

    if (!studentMap.has(s.perfilId)) {
      studentMap.set(s.perfilId, {
        perfilId: s.perfilId,
        nombre: s.alumnoNombre,
        email: s.alumnoEmail,
      });
    }

    const modalidad = resolveModalidadExamen({
      tipo: meta.tipo,
      bloqueSlug: meta.bloqueId ? bloqueById.get(meta.bloqueId)?.slug : null,
      bloqueTitulo: meta.bloqueTitulo,
    });

    const sc = calculateEvaluationScore({
      totalPreguntas: meta.totalPreguntas,
      aciertos: s.aciertos,
      fallos: s.fallos,
      cuerpo: s.cuerpoOposicion,
      modalidad,
    });

    intentosDataset.push({
      sesionId: s.id,
      perfilId: s.perfilId,
      alumnoNombre: s.alumnoNombre,
      alumnoEmail: s.alumnoEmail,
      cuerpoOposicion: s.cuerpoOposicion,
      evaluacionId: s.evaluacionId,
      evaluacionTitulo: meta.tituloVisible,
      evaluacionTipo: meta.tipo,
      bloqueId: meta.bloqueId,
      bloqueTitulo: meta.bloqueTitulo,
      temaId: meta.temaId,
      temaTitulo: meta.temaTitulo,
      esRepaso: meta.esRepaso,
      totalPreguntas: meta.totalPreguntas,
      aciertos: s.aciertos,
      fallos: s.fallos,
      blancas: s.blancas,
      notaSobre10: sc.notaSobre10,
      puntuacionOficial: sc.puntuacionOficial,
      puntuacionMaxima: sc.puntuacionMaxima,
      porcentajeAciertos: sc.porcentajeAciertos,
      fechaEn: s.finEn ?? s.inicioEn,
    });
  }

  const globalTotalSlots = globalAciertos + globalFallos + globalBlancas;
  const alumnos = [...studentMap.values()].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es"),
  );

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
    alumnos,
    evaluaciones: evaluacionesSummary,
    intentosDataset,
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

  const [evRow] = await db
    .select({
      ev: evaluaciones,
      bloqueSlug: bloques.slug,
      bloqueTitulo: bloques.tituloVisible,
      temaBloqueId: temas.bloqueId,
    })
    .from(evaluaciones)
    .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
    .leftJoin(subtemas, eq(subtemas.id, evaluaciones.subtemaId))
    .leftJoin(temas, eq(temas.id, subtemas.temaId))
    .where(eq(evaluaciones.id, evaluacionId))
    .limit(1);

  const ev = evRow?.ev;
  if (!ev) {
    return null;
  }

  let resolvedBloqueSlug = evRow.bloqueSlug;
  let resolvedBloqueTitulo = evRow.bloqueTitulo;
  if (!resolvedBloqueSlug && evRow.temaBloqueId) {
    const [tb] = await db
      .select({ slug: bloques.slug, tituloVisible: bloques.tituloVisible })
      .from(bloques)
      .where(eq(bloques.id, evRow.temaBloqueId))
      .limit(1);
    resolvedBloqueSlug = tb?.slug ?? null;
    resolvedBloqueTitulo = tb?.tituloVisible ?? null;
  }
  const modalidad = resolveModalidadExamen({
    tipo: ev.tipo,
    bloqueSlug: resolvedBloqueSlug,
    bloqueTitulo: resolvedBloqueTitulo,
    evaluacionSlug: ev.slug,
  });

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
        cuerpoOposicion: perfiles.cuerpoOposicion,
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

  const sessionById = new Map(completedSessions.map((s) => [s.sesionId, s]));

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
              cuerpo: s.cuerpoOposicion,
              modalidad,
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
        cuerpoOposicion: s.cuerpoOposicion,
        estado: s.estado,
        aciertos: s.aciertos,
        fallos: s.fallos,
        blancas: s.blancas,
        notaSobre10: score ? score.notaSobre10 : null,
        puntuacionOficial: score ? score.puntuacionOficial : null,
        puntuacionMaxima: score ? score.puntuacionMaxima : null,
        etiquetaBaremo: score ? score.etiquetaBaremo : null,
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
