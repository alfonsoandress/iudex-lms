"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  AttemptReviewPanel,
  type ReviewFilter,
  type SerializedCompletedReview,
} from "@/components/evaluation/AttemptReviewPanel";
import {
  ExamRunnerClient,
  type SerializedOwnAttemptSummary,
} from "@/components/evaluation/ExamRunnerClient";
import type { TipoEvaluacion } from "@/lib/evaluation/evaluation-service";
import {
  CUERPO_OPOSICION_LABELS,
  type CuerpoOposicion,
} from "@/lib/evaluation/scoring";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export type TeacherEvalTab = "resultados" | "hacer" | "plantilla";

export interface SerializedQuestionTemplate {
  id: string;
  orden: number;
  enunciado: string;
  explicacion: string | null;
  referenciaLegal: string | null;
  opciones: Array<{
    id: string;
    orden: number;
    texto: string;
    esCorrecta: boolean;
  }>;
}

export interface SerializedFailedStudentDetail {
  perfilId: string;
  nombre: string;
  email: string;
  vecesFallada: number;
  ultimaOpcionMarcada: string | null;
  ultimoFalloEn: string;
}

export interface SerializedQuestionAnalysis {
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
  alumnosQueFallaron: SerializedFailedStudentDetail[];
  alumnosQueAcertaron: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    vecesAcertada: number;
  }>;
}

export interface SerializedEvaluationStudentAttempt {
  sesionId: string;
  perfilId: string;
  alumnoNombre: string;
  alumnoEmail: string;
  cuerpoOposicion?: CuerpoOposicion;
  estado: "en_curso" | "completada" | "congelada";
  aciertos: number;
  fallos: number;
  blancas: number;
  notaSobre10: number | null;
  puntuacionOficial?: number | null;
  puntuacionMaxima?: number | null;
  etiquetaBaremo?: string | null;
  porcentajeAciertos: number | null;
  motivoCongelacion: string | null;
  inicioEn: string;
  finEn: string | null;
}

export interface SerializedEvaluationStudentSummary {
  perfilId: string;
  nombre: string;
  email: string;
  intentosCompletados: number;
  mejorNotaSobre10: number | null;
  ultimaNotaSobre10: number | null;
  notaMediaSobre10: number | null;
  totalAciertos: number;
  totalFallos: number;
  ultimoIntentoEn: string;
}

export interface SerializedInternalResults {
  evaluacion: {
    id: string;
    slug: string;
    tipo: TipoEvaluacion;
    tituloVisible: string;
    estadoVisibilidad: string;
    totalPreguntas: number;
    scoringRuleLabel?: string;
    scoringContextLabel?: string;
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
  preguntasAnalisis: SerializedQuestionAnalysis[];
  intentosAlumnos: SerializedEvaluationStudentAttempt[];
  resumenPorAlumno: SerializedEvaluationStudentSummary[];
}

export interface TeacherEvaluationWorkspaceClientProps {
  initialTab: TeacherEvalTab;
  evaluacion: {
    id: string;
    tituloVisible: string;
    tipo: TipoEvaluacion;
    instrucciones: string | null;
    enunciadoCompartido: string | null;
    estadoVisibilidad: string;
    totalPreguntas: number;
    scoringRuleLabel?: string;
    scoringContextLabel?: string;
  };
  results: SerializedInternalResults;
  questionsTemplate: SerializedQuestionTemplate[];
  teacherOwnAttempts: SerializedOwnAttemptSummary[];
  backHref: string;
  backLabel: string;
}

function formatMadridDateClient(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function TeacherEvaluationWorkspaceClient({
  initialTab,
  evaluacion,
  results,
  questionsTemplate,
  teacherOwnAttempts,
  backHref,
  backLabel,
}: TeacherEvaluationWorkspaceClientProps) {
  const [activeTab, setActiveTab] = useState<TeacherEvalTab>(initialTab);
  const [questionSort, setQuestionSort] = useState<
    "mas_falladas" | "orden" | "menor_acierto"
  >("mas_falladas");
  const [onlyFailedQuestions, setOnlyFailedQuestions] = useState(false);

  const [selectedReview, setSelectedReview] =
    useState<SerializedCompletedReview | null>(null);
  const [selectedReviewFilter, setSelectedReviewFilter] =
    useState<ReviewFilter>("todas");
  const [loadingReviewId, setLoadingReviewId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const sortedQuestions = useMemo(() => {
    const base = onlyFailedQuestions
      ? results.preguntasAnalisis.filter((q) => q.fallos > 0)
      : [...results.preguntasAnalisis];

    return base.sort((a, b) => {
      if (questionSort === "orden") {
        return a.orden - b.orden;
      }
      if (questionSort === "menor_acierto") {
        const aRate = a.tasaAciertoPorcentaje ?? 101;
        const bRate = b.tasaAciertoPorcentaje ?? 101;
        if (aRate !== bRate) return aRate - bRate;
        return b.fallos - a.fallos;
      }
      if (b.fallos !== a.fallos) return b.fallos - a.fallos;
      return a.orden - b.orden;
    });
  }, [onlyFailedQuestions, questionSort, results.preguntasAnalisis]);

  const handleOpenStudentAttempt = useCallback(
    async (sesionId: string, filter: ReviewFilter) => {
      setLoadingReviewId(sesionId);
      setReviewError(null);
      try {
        const res = await fetch(
          `/api/aula/intentos/${encodeURIComponent(sesionId)}`,
        );
        if (!res.ok) {
          setReviewError("No se pudo cargar el detalle del intento.");
          return;
        }
        const data = (await res.json()) as {
          revision: SerializedCompletedReview;
        };
        setSelectedReviewFilter(filter);
        setSelectedReview(data.revision);
      } catch {
        setReviewError("Error de conexión al cargar el intento.");
      } finally {
        setLoadingReviewId(null);
      }
    },
    [],
  );

  const tabs: Array<{ id: TeacherEvalTab; label: string; badge?: string }> = [
    {
      id: "resultados",
      label: "Ver resultados",
      badge: `${results.resumen.intentosCompletados}`,
    },
    {
      id: "hacer",
      label: "Hacer el test",
    },
    {
      id: "plantilla",
      label: "Plantilla y soluciones",
      badge: `${evaluacion.totalPreguntas}`,
    },
  ];

  const hasTeacherActiveAttempt = teacherOwnAttempts.some(
    (a) => a.estado === "en_curso",
  );

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Modos de vista docente del test"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              onClick={() => {
                setActiveTab(tab.id);
                setSelectedReview(null);
              }}
              className={`relative shrink-0 cursor-pointer px-4 py-3 text-sm font-semibold transition-colors ${
                selected
                  ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
              {tab.badge ? (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RESULTADOS INTERNOS DEL TEST */}
      <div
        role="tabpanel"
        aria-labelledby="tab-resultados"
        hidden={activeTab !== "resultados"}
      >
        {activeTab === "resultados" ? (
          selectedReview ? (
            <AttemptReviewPanel
              key={`${selectedReview.sesionId}-${selectedReviewFilter}`}
              review={selectedReview}
              initialFilter={selectedReviewFilter}
              showStudentBanner={true}
              onBackToHistory={() => setSelectedReview(null)}
              backToHistoryLabel="Volver a resultados del test"
            />
          ) : (
            <div className="space-y-8">
              <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-medium text-slate-500">
                    Intentos completados
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-iudex-primary">
                    {results.resumen.intentosCompletados}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {results.resumen.alumnosDistintos}{" "}
                    {results.resumen.alumnosDistintos === 1
                      ? "alumno distinto"
                      : "alumnos distintos"}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-medium text-slate-500">
                    Nota media
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-900">
                    {results.resumen.notaMediaSobre10 !== null
                      ? `${results.resumen.notaMediaSobre10.toFixed(2)} / 10`
                      : "—"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {results.resumen.notaMinSobre10 !== null &&
                    results.resumen.notaMaxSobre10 !== null
                      ? `Mín ${results.resumen.notaMinSobre10.toFixed(2)} · Máx ${results.resumen.notaMaxSobre10.toFixed(2)}`
                      : "Sin datos aún"}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-medium text-slate-500">
                    Tasa de acierto
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                    {results.resumen.tasaAciertoPorcentaje !== null
                      ? `${results.resumen.tasaAciertoPorcentaje.toFixed(1)}%`
                      : "—"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {results.resumen.totalAciertos} aciertos
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-medium text-slate-500">
                    Total fallos
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-red-700">
                    {results.resumen.totalFallos}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {results.resumen.totalBlancas} en blanco
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-medium text-slate-500">
                    En curso / Congelados
                  </p>
                  <p className="mt-1.5 text-2xl font-bold text-slate-900">
                    {results.resumen.intentosEnCurso} /{" "}
                    <span
                      className={
                        results.resumen.intentosCongelados > 0
                          ? "text-red-700"
                          : "text-slate-500"
                      }
                    >
                      {results.resumen.intentosCongelados}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Control de integridad
                  </p>
                </div>
              </section>

              {reviewError ? (
                <p
                  role="alert"
                  className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {reviewError}
                </p>
              ) : null}

              {results.resumen.intentosCompletados === 0 ? (
                <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                  <p className="text-sm font-semibold text-slate-800">
                    Todavía ningún alumno ha completado este test.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Cuando los alumnos entreguen sus intentos, aquí aparecerá el
                    análisis pregunta por pregunta, qué alumnos fallan cada
                    pregunta y sus exámenes corregidos.
                  </p>
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab("hacer")}
                      className="cursor-pointer rounded-xl bg-iudex-primary px-4 py-2 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
                    >
                      Probar test como docente
                    </button>
                  </div>
                </section>
              ) : (
                <>
                  {/* Preguntas más falladas del test */}
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">
                          Análisis por pregunta y alumnos que fallan
                        </h2>
                        <p className="text-xs text-slate-500">
                          Detecta qué preguntas generan más errores en este test
                          y exactamente qué alumnos las fallaron.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={onlyFailedQuestions}
                            onChange={(e) =>
                              setOnlyFailedQuestions(e.target.checked)
                            }
                            className="h-4 w-4 rounded accent-iudex-primary"
                          />
                          Solo con fallos
                        </label>

                        <select
                          aria-label="Ordenar preguntas"
                          value={questionSort}
                          onChange={(e) =>
                            setQuestionSort(
                              e.target.value as
                                | "mas_falladas"
                                | "orden"
                                | "menor_acierto",
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          <option value="mas_falladas">
                            Más falladas primero
                          </option>
                          <option value="menor_acierto">
                            Menor % de acierto
                          </option>
                          <option value="orden">Orden del test</option>
                        </select>
                      </div>
                    </div>

                    {sortedQuestions.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-sm">
                        Ninguna pregunta ha sido fallada todavía en los intentos
                        completados.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {sortedQuestions.map((q) => {
                          const total = Math.max(1, q.totalIntentos);
                          const hitPct = Math.round((q.aciertos / total) * 100);
                          const failPct = Math.round((q.fallos / total) * 100);
                          const blankPct = Math.max(0, 100 - hitPct - failPct);

                          return (
                            <article
                              key={q.preguntaId}
                              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="max-w-3xl">
                                  <h3 className="text-sm font-semibold leading-relaxed text-slate-900">
                                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-700">
                                      P.{q.orden}
                                    </span>
                                    {q.enunciado}
                                  </h3>
                                  {q.opcionCorrecta ? (
                                    <p className="mt-1.5 text-xs text-emerald-800">
                                      <strong>Correcta:</strong>{" "}
                                      {q.opcionCorrecta}
                                    </p>
                                  ) : null}
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs">
                                  <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                                    {q.fallos}{" "}
                                    {q.fallos === 1 ? "fallo" : "fallos"} (
                                    {q.tasaFalloPorcentaje?.toFixed(0) ?? 0}%)
                                  </span>
                                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                                    {q.aciertos} aciertos
                                  </span>
                                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600">
                                    {q.blancas} blancas
                                  </span>
                                </div>
                              </div>

                              <div
                                aria-label={`Distribución pregunta ${q.orden}: ${hitPct}% aciertos, ${failPct}% fallos, ${blankPct}% en blanco`}
                                className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-100"
                              >
                                {hitPct > 0 ? (
                                  <div
                                    style={{ width: `${hitPct}%` }}
                                    className="bg-emerald-500"
                                  />
                                ) : null}
                                {failPct > 0 ? (
                                  <div
                                    style={{ width: `${failPct}%` }}
                                    className="bg-red-500"
                                  />
                                ) : null}
                                {blankPct > 0 ? (
                                  <div
                                    style={{ width: `${blankPct}%` }}
                                    className="bg-slate-300"
                                  />
                                ) : null}
                              </div>

                              {q.alumnosQueFallaron.length > 0 ? (
                                <div className="mt-3 rounded-xl border border-red-100 bg-red-50/50 p-3">
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-red-800">
                                    Alumnos que fallaron esta pregunta (
                                    {q.alumnosQueFallaron.length})
                                  </p>
                                  <ul className="mt-2 space-y-1.5">
                                    {q.alumnosQueFallaron.map((st) => (
                                      <li
                                        key={st.perfilId}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center gap-2">
                                          <Link
                                            href={`/profesor/resultados?tab=graficas&alumno=${encodeURIComponent(st.perfilId)}`}
                                            className="font-semibold text-iudex-primary hover:underline"
                                          >
                                            {st.nombre}
                                          </Link>
                                          <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-800">
                                            {st.vecesFallada}×
                                          </span>
                                        </div>
                                        {st.ultimaOpcionMarcada ? (
                                          <span className="text-[11px] text-slate-600">
                                            Marcó:{" "}
                                            <em className="text-red-800">
                                              {st.ultimaOpcionMarcada}
                                            </em>
                                          </span>
                                        ) : null}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ) : null}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Resumen por alumno */}
                  <section className="space-y-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Rendimiento por alumno en este test
                      </h2>
                      <p className="text-xs text-slate-500">
                        Comparativa de notas y precisión de los alumnos que han
                        realizado este test.
                      </p>
                    </div>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-labelledby="student-summary-caption"
                      className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <table className="min-w-[680px] w-full border-collapse text-left text-xs">
                        <caption
                          id="student-summary-caption"
                          className="sr-only"
                        >
                          Resumen por alumno en {evaluacion.tituloVisible}
                        </caption>
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Alumno
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Intentos
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Nota media
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Mejor nota
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Última nota
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Aciertos / Fallos
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 text-right font-semibold"
                            >
                              Evolución
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {results.resumenPorAlumno.map((st) => (
                            <tr
                              key={st.perfilId}
                              className="hover:bg-slate-50/60"
                            >
                              <th
                                scope="row"
                                className="px-4 py-3 font-semibold text-slate-900"
                              >
                                {st.nombre}
                                <span className="block text-[11px] font-normal text-slate-500">
                                  {st.email}
                                </span>
                              </th>
                              <td className="px-3 py-3 font-medium text-slate-700">
                                {st.intentosCompletados}
                              </td>
                              <td className="px-3 py-3 font-bold text-iudex-primary">
                                {st.notaMediaSobre10 !== null
                                  ? `${st.notaMediaSobre10.toFixed(2)} / 10`
                                  : "—"}
                              </td>
                              <td className="px-3 py-3 font-semibold text-emerald-700">
                                {st.mejorNotaSobre10 !== null
                                  ? `${st.mejorNotaSobre10.toFixed(2)}`
                                  : "—"}
                              </td>
                              <td className="px-3 py-3 text-slate-700">
                                {st.ultimaNotaSobre10 !== null
                                  ? `${st.ultimaNotaSobre10.toFixed(2)}`
                                  : "—"}
                              </td>
                              <td className="px-3 py-3">
                                <span className="font-semibold text-emerald-700">
                                  {st.totalAciertos}
                                </span>{" "}
                                /{" "}
                                <span className="font-semibold text-red-700">
                                  {st.totalFallos}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <Link
                                  href={`/profesor/resultados?tab=graficas&alumno=${encodeURIComponent(st.perfilId)}`}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                                >
                                  Ver gráfica →
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Intentos individuales */}
                  <section className="space-y-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Intentos individuales de alumnos
                      </h2>
                      <p className="text-xs text-slate-500">
                        Abre cualquier intento completado para inspeccionar
                        exactamente qué respondió, acertó y falló cada alumno.
                      </p>
                    </div>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-labelledby="attempts-list-caption"
                      className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <table className="min-w-[740px] w-full border-collapse text-left text-xs">
                        <caption
                          id="attempts-list-caption"
                          className="sr-only"
                        >
                          Listado de intentos de alumnos en{" "}
                          {evaluacion.tituloVisible}
                        </caption>
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th scope="col" className="px-4 py-3 font-semibold">
                              Alumno
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Fecha
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Estado
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              Nota
                            </th>
                            <th scope="col" className="px-3 py-3 font-semibold">
                              A / F / B
                            </th>
                            <th
                              scope="col"
                              className="px-4 py-3 text-right font-semibold"
                            >
                              Inspección
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {results.intentosAlumnos.map((att) => {
                            const isLoading = loadingReviewId === att.sesionId;
                            return (
                              <tr
                                key={att.sesionId}
                                className="hover:bg-slate-50/60"
                              >
                                <th
                                  scope="row"
                                  className="px-4 py-3 font-semibold text-slate-900"
                                >
                                  <Link
                                    href={`/profesor/resultados?tab=graficas&alumno=${encodeURIComponent(att.perfilId)}`}
                                    className="hover:text-iudex-primary hover:underline"
                                  >
                                    {att.alumnoNombre}
                                  </Link>
                                  {att.cuerpoOposicion ? (
                                    <span className="mt-0.5 block text-[10px] font-medium text-slate-500">
                                      {CUERPO_OPOSICION_LABELS[att.cuerpoOposicion]}
                                    </span>
                                  ) : null}
                                </th>
                                <td className="px-3 py-3 text-slate-600">
                                  {formatMadridDateClient(
                                    att.finEn ?? att.inicioEn,
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {att.estado === "completada" ? (
                                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                                      Completado
                                    </span>
                                  ) : att.estado === "en_curso" ? (
                                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                      En curso
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                                      Congelado
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-3 font-bold text-iudex-primary">
                                  {att.puntuacionOficial !== undefined &&
                                  att.puntuacionOficial !== null &&
                                  att.puntuacionMaxima !== undefined &&
                                  att.puntuacionMaxima !== null ? (
                                    <div>
                                      <span>
                                        {att.puntuacionOficial.toFixed(2)} /{" "}
                                        {Number.isInteger(att.puntuacionMaxima)
                                          ? att.puntuacionMaxima
                                          : att.puntuacionMaxima.toFixed(2)}{" "}
                                        pts
                                      </span>
                                      {att.notaSobre10 !== null ? (
                                        <span className="block text-[11px] font-normal text-slate-500">
                                          {att.notaSobre10.toFixed(2)} / 10
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : att.notaSobre10 !== null ? (
                                    `${att.notaSobre10.toFixed(2)} / 10`
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="px-3 py-3">
                                  {att.estado === "completada" ? (
                                    <span>
                                      <strong className="text-emerald-700">
                                        {att.aciertos}
                                      </strong>{" "}
                                      /{" "}
                                      <strong className="text-red-700">
                                        {att.fallos}
                                      </strong>{" "}
                                      /{" "}
                                      <span className="text-slate-500">
                                        {att.blancas}
                                      </span>
                                    </span>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {att.estado === "completada" ? (
                                    <div className="inline-flex flex-wrap justify-end gap-2">
                                      <button
                                        type="button"
                                        disabled={isLoading}
                                        onClick={() =>
                                          void handleOpenStudentAttempt(
                                            att.sesionId,
                                            "todas",
                                          )
                                        }
                                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                                      >
                                        {isLoading
                                          ? "Cargando..."
                                          : "Ver examen"}
                                      </button>
                                      {att.fallos > 0 ? (
                                        <button
                                          type="button"
                                          disabled={isLoading}
                                          onClick={() =>
                                            void handleOpenStudentAttempt(
                                              att.sesionId,
                                              "falladas",
                                            )
                                          }
                                          className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                                        >
                                          Falladas ({att.fallos})
                                        </button>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">
                                      {att.motivoCongelacion ?? "Sin entregar"}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
            </div>
          )
        ) : null}
      </div>

      {/* TAB 2: HACER EL TEST COMO DOCENTE */}
      <div
        role="tabpanel"
        aria-labelledby="tab-hacer"
        hidden={activeTab !== "hacer"}
      >
        {activeTab === "hacer" ? (
          <ExamRunnerClient
            evaluacionId={evaluacion.id}
            tituloVisible={evaluacion.tituloVisible}
            esCasoPractico={evaluacion.tipo === "caso_practico"}
            instrucciones={evaluacion.instrucciones}
            totalPreguntas={evaluacion.totalPreguntas}
            scoringRuleLabel={evaluacion.scoringRuleLabel}
            scoringContextLabel={evaluacion.scoringContextLabel}
            hasActiveAttempt={hasTeacherActiveAttempt}
            initialAttempts={teacherOwnAttempts}
            disableIntegrityMonitor={true}
            isTeacherPreview={true}
            backHref={backHref}
            backLabel={backLabel}
          />
        ) : null}
      </div>

      {/* TAB 3: PLANTILLA Y RESPUESTAS CORRECTAS */}
      <div
        role="tabpanel"
        aria-labelledby="tab-plantilla"
        hidden={activeTab !== "plantilla"}
      >
        {activeTab === "plantilla" ? (
          <div className="space-y-6">
            {evaluacion.enunciadoCompartido ? (
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                  Supuesto de Hecho
                </p>
                <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {evaluacion.enunciadoCompartido}
                </div>
              </section>
            ) : null}

            <section className="space-y-4">
              {questionsTemplate.map((q) => (
                <article
                  key={q.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <h2 className="text-sm font-semibold leading-relaxed text-slate-900">
                    {q.orden}. {q.enunciado}
                  </h2>
                  <ul className="mt-3 space-y-1.5">
                    {q.opciones.map((opt, idx) => (
                      <li
                        key={opt.id}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-sm ${
                          opt.esCorrecta
                            ? "border-emerald-300 bg-emerald-50 font-medium text-emerald-900"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <span>
                          <strong className="mr-2">
                            {OPTION_LETTERS[idx] ?? idx + 1})
                          </strong>
                          {opt.texto}
                        </span>
                        {opt.esCorrecta ? (
                          <span className="shrink-0 text-xs font-semibold text-emerald-700">
                            ✓ Correcta
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {q.referenciaLegal || q.explicacion ? (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      {q.referenciaLegal ? (
                        <p className="font-semibold text-iudex-primary">
                          Referencia normativa: {q.referenciaLegal}
                        </p>
                      ) : null}
                      {q.explicacion ? (
                        <p className="mt-1 leading-relaxed">{q.explicacion}</p>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}
