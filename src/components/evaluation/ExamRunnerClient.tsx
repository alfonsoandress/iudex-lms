"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type {
  ActiveEvaluationSessionPayload,
  CompletedEvaluationReview,
} from "@/lib/evaluation/evaluation-service";
import {
  AttemptReviewPanel,
  type ReviewFilter,
  type SerializedCompletedReview,
} from "./AttemptReviewPanel";
import { ExamIntegrityMonitor } from "./ExamIntegrityMonitor";

export interface SerializedOwnAttemptSummary {
  id: string;
  estado: "en_curso" | "completada" | "congelada";
  aciertos: number;
  fallos: number;
  blancas: number;
  totalPreguntas: number;
  notaSobre10: number | null;
  puntuacionOficial?: number | null;
  puntuacionMaxima?: number | null;
  porcentajeAciertos: number | null;
  inicioEn: string;
  finEn: string | null;
}

export interface ExamRunnerClientProps {
  evaluacionId: string;
  tituloVisible: string;
  esCasoPractico: boolean;
  instrucciones: string | null;
  totalPreguntas: number;
  scoringRuleLabel?: string;
  scoringContextLabel?: string;
  hasActiveAttempt: boolean;
  initialAttempts?: SerializedOwnAttemptSummary[];
  disableIntegrityMonitor?: boolean;
  isTeacherPreview?: boolean;
  backHref?: string;
  backLabel?: string;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

function formatMadridDateTimeClient(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Interactive runner for standard civil-service Tests and split-screen Casos Prácticos.
 * Handles attempt start/resume, per-question autosave, post-submission review,
 * and browsing previous completed attempts with failed-question filtering.
 */
export function ExamRunnerClient({
  evaluacionId,
  tituloVisible,
  esCasoPractico,
  instrucciones,
  totalPreguntas,
  scoringRuleLabel = "+0,60 acierto · −0,15 fallo · 0 blanco",
  scoringContextLabel,
  hasActiveAttempt,
  initialAttempts = [],
  disableIntegrityMonitor = false,
  isTeacherPreview = false,
  backHref = "/aula#archivos",
  backLabel = "Volver al explorador",
}: ExamRunnerClientProps) {
  const [phase, setPhase] = useState<"intro" | "active" | "review">("intro");
  const [session, setSession] = useState<ActiveEvaluationSessionPayload | null>(
    null,
  );
  const [review, setReview] = useState<SerializedCompletedReview | null>(null);
  const [reviewInitialFilter, setReviewInitialFilter] =
    useState<ReviewFilter>("todas");
  const [attempts, setAttempts] =
    useState<SerializedOwnAttemptSummary[]>(initialAttempts);
  const [activeAttemptExists, setActiveAttemptExists] =
    useState(hasActiveAttempt);
  const [loadingAttemptId, setLoadingAttemptId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAllQuestionsMobile, setShowAllQuestionsMobile] = useState(false);
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [incidentCount, setIncidentCount] = useState(0);
  const [isFrozen, setIsFrozen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleIncidentRecorded = useCallback(
    (info: { totalIncidents: number; frozen: boolean }) => {
      setIncidentCount(info.totalIncidents);
      if (info.frozen) {
        setIsFrozen(true);
      }
    },
    [],
  );

  const handleStartOrResume = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/aula/evaluaciones/${encodeURIComponent(evaluacionId)}/intentos`,
        { method: "POST" },
      );

      if (!response.ok) {
        setError(
          "No se pudo iniciar la evaluación. Comprueba que está publicada y activa.",
        );
        return;
      }

      const data = (await response.json()) as {
        intento: ActiveEvaluationSessionPayload;
      };

      const initialAnswers: Record<string, string | null> = {};
      for (const q of data.intento.preguntas) {
        initialAnswers[q.id] = q.opcionSeleccionadaId;
      }

      setSession(data.intento);
      setAnswers(initialAnswers);
      setCurrentIndex(0);
      setActiveAttemptExists(true);
      setPhase("active");
    } catch {
      setError("Error de conexión al iniciar el intento.");
    } finally {
      setBusy(false);
    }
  }, [evaluacionId]);

  const handleOpenPastAttempt = useCallback(
    async (sesionId: string, initialFilter: ReviewFilter) => {
      setLoadingAttemptId(sesionId);
      setError(null);
      try {
        const response = await fetch(
          `/api/aula/intentos/${encodeURIComponent(sesionId)}`,
        );
        if (!response.ok) {
          setError("No se pudo cargar la revisión de ese intento.");
          return;
        }
        const data = (await response.json()) as {
          revision: SerializedCompletedReview;
        };
        setReviewInitialFilter(initialFilter);
        setReview(data.revision);
        setPhase("review");
      } catch {
        setError("Error de conexión al cargar el intento anterior.");
      } finally {
        setLoadingAttemptId(null);
      }
    },
    [],
  );

  const handleSelectOption = useCallback(
    async (preguntaId: string, opcionId: string | null) => {
      if (!session) return;
      const previous = answers[preguntaId] ?? null;
      setAnswers((prev) => ({ ...prev, [preguntaId]: opcionId }));
      setSavingQuestionId(preguntaId);
      setError(null);

      try {
        const response = await fetch(
          `/api/aula/intentos/${encodeURIComponent(session.sesionId)}/respuestas`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ preguntaId, opcionId }),
          },
        );

        if (!response.ok) {
          setAnswers((prev) => ({ ...prev, [preguntaId]: previous }));
          setError("No se pudo guardar la respuesta. Inténtalo de nuevo.");
        }
      } catch {
        setAnswers((prev) => ({ ...prev, [preguntaId]: previous }));
        setError("Error de red al autoguardar la respuesta.");
      } finally {
        setSavingQuestionId(null);
      }
    },
    [answers, session],
  );

  const handleFinalize = useCallback(async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/aula/intentos/${encodeURIComponent(session.sesionId)}/finalizar`,
        { method: "POST" },
      );

      if (!response.ok) {
        setError(
          "No se pudo finalizar el examen. Si el intento fue congelado, contacta con tu profesor.",
        );
        return;
      }

      const data = (await response.json()) as {
        revision: CompletedEvaluationReview;
      };
      const completedSummary: SerializedOwnAttemptSummary = {
        id: data.revision.sesionId,
        estado: "completada",
        aciertos: data.revision.puntuacion.aciertos,
        fallos: data.revision.puntuacion.fallos,
        blancas: data.revision.puntuacion.blancas,
        totalPreguntas: data.revision.puntuacion.totalPreguntas,
        notaSobre10: data.revision.puntuacion.notaSobre10,
        puntuacionOficial: data.revision.puntuacion.puntuacionOficial,
        puntuacionMaxima: data.revision.puntuacion.puntuacionMaxima,
        porcentajeAciertos: data.revision.puntuacion.porcentajeAciertos,
        inicioEn:
          typeof data.revision.inicioEn === "string"
            ? data.revision.inicioEn
            : new Date(data.revision.inicioEn).toISOString(),
        finEn:
          typeof data.revision.finEn === "string"
            ? data.revision.finEn
            : new Date(data.revision.finEn).toISOString(),
      };
      setAttempts((prev) => [
        completedSummary,
        ...prev.filter((item) => item.id !== completedSummary.id),
      ]);
      setActiveAttemptExists(false);
      setReviewInitialFilter("todas");
      setReview(data.revision);
      setPhase("review");
      setConfirmFinalize(false);
    } catch {
      setError("Error de conexión al corregir el examen.");
    } finally {
      setBusy(false);
    }
  }, [session]);

  if (phase === "intro") {
    const completedAttempts = attempts.filter((a) => a.estado === "completada");

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:space-y-6 sm:p-8">
          {isTeacherPreview ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              Modo práctica docente: puedes completar y corregir este test como
              un alumno. Tus intentos de prueba no afectan a las estadísticas ni
              al seguimiento del alumnado.
            </div>
          ) : null}

          <div className="space-y-2">
            <span className="inline-block rounded-full bg-iudex-primary/10 px-3 py-1 text-xs font-semibold text-iudex-primary">
              {esCasoPractico
                ? "Caso Práctico (Pantalla Dividida)"
                : "Simulacro Tipo Test"}
            </span>
            <h1 className="text-2xl font-bold text-slate-900">
              {tituloVisible}
            </h1>
            {instrucciones ? (
              <p className="text-sm leading-relaxed text-slate-600">
                {instrucciones}
              </p>
            ) : null}
          </div>

          <dl className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500">Preguntas</dt>
              <dd className="mt-1 font-bold text-slate-900">
                {totalPreguntas}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Corrección oficial
              </dt>
              <dd className="mt-1 font-bold text-slate-900">
                {scoringRuleLabel}
              </dd>
              {scoringContextLabel ? (
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {scoringContextLabel}
                </p>
              ) : null}
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">
                Tus intentos completados
              </dt>
              <dd className="mt-1 font-bold text-iudex-primary">
                {completedAttempts.length}
              </dd>
            </div>
          </dl>

          {error ? (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <Link
              href={backHref}
              className="inline-flex min-h-10 items-center justify-center text-sm font-medium text-slate-600 hover:text-iudex-primary sm:min-h-0 sm:justify-start"
            >
              ← {backLabel}
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={handleStartOrResume}
              className="min-h-11 w-full cursor-pointer rounded-xl bg-iudex-primary px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-50 sm:w-auto"
            >
              {busy
                ? "Preparando test..."
                : activeAttemptExists
                  ? "Reanudar intento en curso"
                  : completedAttempts.length > 0
                    ? "Realizar nuevo intento"
                    : "Comenzar test"}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {isTeacherPreview
                  ? "Tus intentos de prueba anteriores"
                  : "Tus intentos anteriores"}
              </h2>
              <p className="text-xs text-slate-500">
                Consulta tus resultados previos, revisa las preguntas acertadas
                y repasa exactamente las que fallaste.
              </p>
            </div>
            {!isTeacherPreview ? (
              <Link
                href="/aula/fallos"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cuaderno global de fallos →
              </Link>
            ) : null}
          </div>

          {attempts.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">
              Todavía no has realizado ningún intento en este test. Cuando lo
              finalices, aquí podrás revisar todas tus respuestas y ver qué
              preguntas has fallado.
            </p>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="own-attempts-caption"
              className="iudex-table-container mt-4 rounded-xl border border-slate-200"
            >
              <table className="iudex-responsive-table w-full border-collapse text-left text-xs">
                <caption id="own-attempts-caption" className="sr-only">
                  Historial de intentos anteriores en {tituloVisible}
                </caption>
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Intento y fecha
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Estado
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Nota
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Aciertos
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Fallos
                    </th>
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Blancas
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      Revisión
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.map((attempt, idx) => {
                    const attemptNumber = attempts.length - idx;
                    const isLoading = loadingAttemptId === attempt.id;
                    return (
                      <tr key={attempt.id} className="hover:bg-slate-50/60">
                        <th
                          scope="row"
                          className="px-4 py-3 font-semibold text-slate-900"
                        >
                          <span>Intento #{attemptNumber}</span>
                          <span className="block text-[11px] font-normal text-slate-500">
                            {formatMadridDateTimeClient(
                              attempt.finEn ?? attempt.inicioEn,
                            )}
                          </span>
                        </th>
                        <td data-label="Estado" className="px-3 py-3">
                          {attempt.estado === "completada" ? (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Completado
                            </span>
                          ) : attempt.estado === "en_curso" ? (
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              En curso
                            </span>
                          ) : (
                            <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                              Congelado
                            </span>
                          )}
                        </td>
                        <td
                          data-label="Nota"
                          className="px-3 py-3 font-bold text-iudex-primary"
                        >
                          {attempt.puntuacionOficial !== undefined &&
                          attempt.puntuacionOficial !== null &&
                          attempt.puntuacionMaxima !== undefined &&
                          attempt.puntuacionMaxima !== null ? (
                            <div>
                              <span>
                                {attempt.puntuacionOficial.toFixed(2)} /{" "}
                                {Number.isInteger(attempt.puntuacionMaxima)
                                  ? attempt.puntuacionMaxima
                                  : attempt.puntuacionMaxima.toFixed(2)}{" "}
                                pts
                              </span>
                              {attempt.notaSobre10 !== null ? (
                                <span className="block text-[11px] font-normal text-slate-500">
                                  {attempt.notaSobre10.toFixed(2)} / 10
                                </span>
                              ) : null}
                            </div>
                          ) : attempt.notaSobre10 !== null ? (
                            `${attempt.notaSobre10.toFixed(2)} / 10`
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          data-label="Aciertos"
                          className="px-3 py-3 font-semibold text-emerald-700"
                        >
                          {attempt.estado === "completada"
                            ? attempt.aciertos
                            : "—"}
                        </td>
                        <td
                          data-label="Fallos"
                          className="px-3 py-3 font-semibold text-red-700"
                        >
                          {attempt.estado === "completada"
                            ? attempt.fallos
                            : "—"}
                        </td>
                        <td
                          data-label="Blancas"
                          className="px-3 py-3 text-slate-600"
                        >
                          {attempt.estado === "completada"
                            ? attempt.blancas
                            : "—"}
                        </td>
                        <td
                          data-actions="true"
                          className="px-4 py-3 text-right"
                        >
                          {attempt.estado === "completada" ? (
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={() =>
                                  void handleOpenPastAttempt(
                                    attempt.id,
                                    "todas",
                                  )
                                }
                                className="min-h-9 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 sm:min-h-0 sm:px-2.5 sm:py-1"
                              >
                                {isLoading ? "Cargando..." : "Ver revisión"}
                              </button>
                              {attempt.fallos > 0 ? (
                                <button
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() =>
                                    void handleOpenPastAttempt(
                                      attempt.id,
                                      "falladas",
                                    )
                                  }
                                  className="min-h-9 cursor-pointer rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50 sm:min-h-0 sm:px-2.5 sm:py-1"
                                >
                                  Falladas ({attempt.fallos})
                                </button>
                              ) : null}
                            </div>
                          ) : attempt.estado === "en_curso" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStartOrResume()}
                              className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0 sm:py-1"
                            >
                              Continuar
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              No revisable
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (phase === "review" && review) {
    return (
      <div className="mx-auto max-w-5xl">
        <AttemptReviewPanel
          key={`${review.sesionId}-${reviewInitialFilter}`}
          review={review}
          initialFilter={reviewInitialFilter}
          onBackToHistory={() => {
            setReview(null);
            setSession(null);
            setPhase("intro");
          }}
          onRepeat={() => {
            setReview(null);
            setSession(null);
            setIncidentCount(0);
            setIsFrozen(false);
            void handleStartOrResume();
          }}
          repeatBusy={busy}
          backHref={backHref}
          backLabel={backLabel}
        />
      </div>
    );
  }

  if (!session) {
    return null;
  }

  if (isFrozen) {
    return (
      <section className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold tracking-wider text-red-700 uppercase">
          Intento Congelado por Control de Integridad
        </p>
        <h1 className="text-2xl font-bold text-slate-900">
          {session.evaluacion.tituloVisible}
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Se han detectado múltiples cambios de pestaña o pérdida de foco
          durante la realización del examen ({incidentCount} avisos). Por
          seguridad académica, este intento ha quedado congelado y registrado
          para revisión del profesor.
        </p>
        <div className="pt-2">
          <Link
            href={backHref}
            className="inline-block rounded-xl bg-iudex-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-iudex-primary-hover"
          >
            ← {backLabel}
          </Link>
        </div>
      </section>
    );
  }

  const questions = session.preguntas;
  const activeQuestion = questions[currentIndex] ?? questions[0];
  const answeredCount = Object.values(answers).filter((v) => v !== null).length;
  const showSplitScreen =
    session.evaluacion.esCasoPractico &&
    Boolean(session.evaluacion.enunciadoCompartido);

  const examWorkspace = (
    <div className="space-y-5">
      {!disableIntegrityMonitor ? (
        <ExamIntegrityMonitor
          sesionId={session.sesionId}
          active={phase === "active" && !isFrozen}
          onIncidentRecorded={handleIncidentRecorded}
        />
      ) : null}

      {incidentCount > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
        >
          Aviso de integridad: se ha registrado un cambio de pestaña o pérdida
          de foco ({incidentCount} / 5). Mantén esta pestaña activa hasta
          finalizar el examen.
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:gap-3 sm:px-5 sm:py-3.5">
        <div className="text-xs font-medium text-slate-600">
          Respondidas:{" "}
          <strong className="text-slate-900">
            {answeredCount} / {questions.length}
          </strong>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <span className="text-[11px] text-slate-500 sm:text-xs">
            {savingQuestionId ? "Guardando..." : "Autoguardado activo"}
          </span>

          {!confirmFinalize ? (
            <button
              type="button"
              onClick={() => setConfirmFinalize(true)}
              className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover sm:min-h-0"
            >
              Finalizar test
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleFinalize}
                className="min-h-9 cursor-pointer rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 sm:min-h-0"
              >
                {busy ? "Corrigiendo..." : "Confirmar entrega"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmFinalize(false)}
                className="min-h-9 cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}

      <nav
        aria-label="Navegación de preguntas"
        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4"
      >
        {questions.length > 15 ? (
          <div className="mb-2 flex items-center justify-between gap-2 sm:hidden">
            <span className="text-xs font-semibold text-slate-700">
              Pregunta {currentIndex + 1} de {questions.length}
            </span>
            <button
              type="button"
              aria-expanded={showAllQuestionsMobile}
              onClick={() => setShowAllQuestionsMobile((v) => !v)}
              className="min-h-8 cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-iudex-primary"
            >
              {showAllQuestionsMobile
                ? "Ocultar mapa ▴"
                : `Ver todas (${questions.length}) ▾`}
            </button>
          </div>
        ) : null}

        <div
          className={
            questions.length > 15 && !showAllQuestionsMobile
              ? "flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
              : "flex flex-wrap gap-1.5"
          }
        >
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isAnswered =
              answers[q.id] !== null && answers[q.id] !== undefined;
            let tone =
              "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
            if (isCurrent) {
              tone = "border-iudex-primary bg-iudex-primary text-white";
            } else if (isAnswered) {
              tone = "border-emerald-300 bg-emerald-50 text-emerald-800";
            }

            return (
              <button
                key={q.id}
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => setCurrentIndex(idx)}
                className={`h-9 w-9 shrink-0 cursor-pointer rounded-lg border text-xs font-semibold transition sm:h-8 sm:w-8 ${tone}`}
              >
                {q.orden}
              </button>
            );
          })}
        </div>
      </nav>

      {activeQuestion ? (
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap sm:gap-4">
            <h2 className="text-[15px] font-semibold leading-relaxed text-slate-900 sm:text-base">
              {activeQuestion.orden}. {activeQuestion.enunciado}
            </h2>
            {answers[activeQuestion.id] ? (
              <button
                type="button"
                onClick={() => handleSelectOption(activeQuestion.id, null)}
                className="shrink-0 cursor-pointer text-xs font-medium text-slate-500 underline-offset-4 hover:text-iudex-primary hover:underline"
              >
                Dejar en blanco
              </button>
            ) : null}
          </div>

          <fieldset className="mt-4 space-y-2.5 sm:mt-5">
            <legend className="sr-only">
              Opciones para la pregunta {activeQuestion.orden}
            </legend>
            {activeQuestion.opciones.map((opt, idx) => {
              const selected = answers[activeQuestion.id] === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition sm:p-4 ${
                    selected
                      ? "border-iudex-primary bg-iudex-primary/5 font-medium text-slate-900"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <input
                    type="radio"
                    name={`pregunta-${activeQuestion.id}`}
                    checked={selected}
                    onChange={() =>
                      handleSelectOption(activeQuestion.id, opt.id)
                    }
                    className="mt-0.5 h-5 w-5 shrink-0 accent-iudex-primary sm:h-4 sm:w-4"
                  />
                  <span className="leading-relaxed">
                    <strong className="mr-2">
                      {OPTION_LETTERS[idx] ?? idx + 1})
                    </strong>
                    {opt.texto}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="min-h-11 flex-1 cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:flex-initial sm:rounded-lg sm:font-medium"
            >
              ← Anterior
            </button>
            <button
              type="button"
              disabled={currentIndex >= questions.length - 1}
              onClick={() =>
                setCurrentIndex((prev) =>
                  Math.min(questions.length - 1, prev + 1),
                )
              }
              className="min-h-11 flex-1 cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:flex-initial sm:rounded-lg sm:font-medium"
            >
              Siguiente →
            </button>
          </div>
        </article>
      ) : null}
    </div>
  );

  if (showSplitScreen) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Mobile & tablet collapsible Supuesto de Hecho for effortless peeking */}
        <details className="rounded-2xl border border-iudex-primary/30 bg-white shadow-sm lg:hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-iudex-primary">
            <span>Supuesto de Hecho · Caso Práctico</span>
            <span className="rounded-lg bg-iudex-primary/10 px-2.5 py-1 text-xs font-semibold">
              Abrir / Ocultar ▾
            </span>
          </summary>
          <div className="max-h-[45dvh] overflow-y-auto border-t border-slate-100 px-4 py-4">
            <h1 className="text-base font-bold text-slate-900">
              {session.evaluacion.tituloVisible}
            </h1>
            <div className="mt-3 space-y-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {session.evaluacion.enunciadoCompartido}
            </div>
          </div>
        </details>

        {/* Desktop persistent sticky split-screen Supuesto de Hecho */}
        <aside className="hidden lg:col-span-5 lg:block">
          <div className="sticky top-20 max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Supuesto de Hecho · Caso Práctico
            </p>
            <h1 className="mt-1 text-lg font-bold text-iudex-primary">
              {session.evaluacion.tituloVisible}
            </h1>
            <div className="mt-4 space-y-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {session.evaluacion.enunciadoCompartido}
            </div>
          </div>
        </aside>

        <div className="lg:col-span-7">{examWorkspace}</div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Simulacro Tipo Test
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          {session.evaluacion.tituloVisible}
        </h1>
      </header>
      {examWorkspace}
    </div>
  );
}
