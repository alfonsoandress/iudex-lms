"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type {
  ActiveEvaluationSessionPayload,
  CompletedEvaluationReview,
} from "@/lib/evaluation/evaluation-service";
import { ExamIntegrityMonitor } from "./ExamIntegrityMonitor";

export interface ExamRunnerClientProps {
  evaluacionId: string;
  tituloVisible: string;
  esCasoPractico: boolean;
  instrucciones: string | null;
  totalPreguntas: number;
  hasActiveAttempt: boolean;
  backHref?: string;
  backLabel?: string;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

/**
 * Interactive runner for standard civil-service Tests and split-screen Casos Prácticos.
 * Handles attempt start/resume, per-question autosave, and post-submission normative review.
 */
export function ExamRunnerClient({
  evaluacionId,
  tituloVisible,
  esCasoPractico,
  instrucciones,
  totalPreguntas,
  hasActiveAttempt,
  backHref = "/aula#archivos",
  backLabel = "Volver al explorador",
}: ExamRunnerClientProps) {
  const [phase, setPhase] = useState<"intro" | "active" | "review">("intro");
  const [session, setSession] = useState<ActiveEvaluationSessionPayload | null>(
    null,
  );
  const [review, setReview] = useState<CompletedEvaluationReview | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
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
      setPhase("active");
    } catch {
      setError("Error de conexión al iniciar el intento.");
    } finally {
      setBusy(false);
    }
  }, [evaluacionId]);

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
    return (
      <section className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="space-y-2">
          <span className="inline-block rounded-full bg-iudex-primary/10 px-3 py-1 text-xs font-semibold text-iudex-primary">
            {esCasoPractico ? "Caso Práctico (Pantalla Dividida)" : "Simulacro Tipo Test"}
          </span>
          <h1 className="text-2xl font-bold text-slate-900">{tituloVisible}</h1>
          {instrucciones ? (
            <p className="text-sm leading-relaxed text-slate-600">
              {instrucciones}
            </p>
          ) : null}
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm">
          <div>
            <dt className="text-xs font-medium text-slate-500">Preguntas</dt>
            <dd className="mt-1 font-bold text-slate-900">{totalPreguntas}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Corrección</dt>
            <dd className="mt-1 font-bold text-slate-900">
              +1 acierto · −0,25 fallo · 0 blanco
            </dd>
          </div>
        </dl>

        {error ? (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between pt-2">
          <Link
            href={backHref}
            className="text-sm font-medium text-slate-600 hover:text-iudex-primary"
          >
            ← {backLabel}
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={handleStartOrResume}
            className="cursor-pointer rounded-xl bg-iudex-primary px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-iudex-primary-hover disabled:opacity-50"
          >
            {busy
              ? "Preparando test..."
              : hasActiveAttempt
                ? "Reanudar intento en curso"
                : "Comenzar test"}
          </button>
        </div>
      </section>
    );
  }

  if (phase === "review" && review) {
    return (
      <section className="mx-auto max-w-5xl space-y-8">
        <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Corrección Oficial Finalizada
              </p>
              <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
                {review.evaluacion.tituloVisible}
              </h1>
            </div>
            <div className="rounded-2xl bg-iudex-primary px-6 py-3 text-right text-white">
              <p className="text-xs opacity-80">Nota oficial</p>
              <p className="text-3xl font-extrabold">
                {review.puntuacion.notaSobre10.toFixed(2)} / 10
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-4 gap-3 text-center">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-xs font-medium text-emerald-700">Aciertos</p>
              <p className="mt-1 text-xl font-bold text-emerald-800">
                {review.puntuacion.aciertos}
              </p>
            </div>
            <div className="rounded-xl bg-red-50 p-3">
              <p className="text-xs font-medium text-red-700">Fallos</p>
              <p className="mt-1 text-xl font-bold text-red-800">
                {review.puntuacion.fallos}
              </p>
            </div>
            <div className="rounded-xl bg-slate-100 p-3">
              <p className="text-xs font-medium text-slate-600">En blanco</p>
              <p className="mt-1 text-xl font-bold text-slate-800">
                {review.puntuacion.blancas}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-xs font-medium text-amber-800">Precisión</p>
              <p className="mt-1 text-xl font-bold text-amber-900">
                {review.puntuacion.porcentajeAciertos.toFixed(1)}%
              </p>
            </div>
          </div>
        </header>

        {review.evaluacion.esCasoPractico &&
        review.evaluacion.enunciadoCompartido ? (
          <details className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <summary className="cursor-pointer text-sm font-semibold text-iudex-primary">
              Ver supuesto de hecho del Caso Práctico
            </summary>
            <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {review.evaluacion.enunciadoCompartido}
            </div>
          </details>
        ) : null}

        <div className="space-y-4">
          {review.preguntas.map((q) => {
            const stateLabel =
              q.opcionSeleccionadaId === null
                ? { text: "En blanco", cls: "bg-slate-100 text-slate-700" }
                : q.esCorrecta
                  ? { text: "Correcta", cls: "bg-emerald-100 text-emerald-800" }
                  : { text: "Incorrecta", cls: "bg-red-100 text-red-800" };

            return (
              <article
                key={q.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {q.orden}. {q.enunciado}
                  </h2>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${stateLabel.cls}`}
                  >
                    {stateLabel.text}
                  </span>
                </div>

                <ul className="mt-4 space-y-2">
                  {q.opciones.map((opt, idx) => {
                    const isSelected = opt.id === q.opcionSeleccionadaId;
                    const isCorrect = opt.esCorrecta;
                    let tone = "border-slate-200 bg-white text-slate-700";
                    if (isCorrect) {
                      tone =
                        "border-emerald-300 bg-emerald-50 font-medium text-emerald-900";
                    } else if (isSelected && !isCorrect) {
                      tone = "border-red-300 bg-red-50 text-red-900";
                    }

                    return (
                      <li
                        key={opt.id}
                        className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${tone}`}
                      >
                        <span>
                          <strong className="mr-2">
                            {OPTION_LETTERS[idx] ?? idx + 1})
                          </strong>
                          {opt.texto}
                        </span>
                        {isCorrect ? (
                          <span className="text-xs font-semibold text-emerald-700">
                            ✓ Correcta
                          </span>
                        ) : isSelected ? (
                          <span className="text-xs font-semibold text-red-700">
                            ✗ Tu respuesta
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>

                {q.explicacion || q.referenciaLegal ? (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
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
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setReview(null);
              setSession(null);
              setIncidentCount(0);
              setIsFrozen(false);
              void handleStartOrResume();
            }}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Repetir test
          </button>
          <Link
            href={backHref}
            className="rounded-xl bg-iudex-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-iudex-primary-hover"
          >
            {backLabel}
          </Link>
        </div>
      </section>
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
      <ExamIntegrityMonitor
        sesionId={session.sesionId}
        active={phase === "active" && !isFrozen}
        onIncidentRecorded={handleIncidentRecorded}
      />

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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="text-xs font-medium text-slate-600">
          Respondidas:{" "}
          <strong className="text-slate-900">
            {answeredCount} / {questions.length}
          </strong>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            {savingQuestionId ? "Guardando..." : "Autoguardado activo"}
          </span>

          {!confirmFinalize ? (
            <button
              type="button"
              onClick={() => setConfirmFinalize(true)}
              className="cursor-pointer rounded-lg bg-iudex-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-iudex-primary-hover"
            >
              Finalizar test
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleFinalize}
                className="cursor-pointer rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {busy ? "Corrigiendo..." : "Confirmar entrega"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmFinalize(false)}
                className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <nav
        aria-label="Navegación de preguntas"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        {questions.map((q, idx) => {
          const isCurrent = idx === currentIndex;
          const isAnswered = answers[q.id] !== null && answers[q.id] !== undefined;
          let tone = "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
          if (isCurrent) {
            tone = "border-iudex-primary bg-iudex-primary text-white";
          } else if (isAnswered) {
            tone = "border-emerald-300 bg-emerald-50 text-emerald-800";
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`h-8 w-8 cursor-pointer rounded-lg border text-xs font-semibold transition ${tone}`}
            >
              {q.orden}
            </button>
          );
        })}
      </nav>

      {activeQuestion ? (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-base font-semibold leading-relaxed text-slate-900">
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

          <fieldset className="mt-5 space-y-2.5">
            <legend className="sr-only">
              Opciones para la pregunta {activeQuestion.orden}
            </legend>
            {activeQuestion.opciones.map((opt, idx) => {
              const selected = answers[activeQuestion.id] === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition ${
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
                    className="mt-0.5 h-4 w-4 accent-iudex-primary"
                  />
                  <span>
                    <strong className="mr-2">
                      {OPTION_LETTERS[idx] ?? idx + 1})
                    </strong>
                    {opt.texto}
                  </span>
                </label>
              );
            })}
          </fieldset>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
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
              className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-6 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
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
