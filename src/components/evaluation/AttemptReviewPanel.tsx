"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CompletedEvaluationReview } from "@/lib/evaluation/evaluation-service";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export type ReviewFilter = "todas" | "falladas" | "acertadas" | "blancas";

export interface SerializedCompletedReview
  extends Omit<CompletedEvaluationReview, "inicioEn" | "finEn"> {
  inicioEn: Date | string;
  finEn: Date | string;
}

export interface AttemptReviewPanelProps {
  review: SerializedCompletedReview;
  initialFilter?: ReviewFilter;
  showStudentBanner?: boolean;
  onRepeat?: () => void;
  repeatBusy?: boolean;
  onBackToHistory?: () => void;
  backToHistoryLabel?: string;
  backHref?: string;
  backLabel?: string;
}

function formatMadridDateClient(input: Date | string): string {
  const date = typeof input === "string" ? new Date(input) : input;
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
 * Reusable post-submission exam review component showing official score,
 * quick failed-question chips, filterable question list, and normative feedback.
 */
export function AttemptReviewPanel({
  review,
  initialFilter = "todas",
  showStudentBanner = false,
  onRepeat,
  repeatBusy = false,
  onBackToHistory,
  backToHistoryLabel = "Volver al historial de intentos",
  backHref,
  backLabel,
}: AttemptReviewPanelProps) {
  const [filter, setFilter] = useState<ReviewFilter>(initialFilter);

  const failedQuestions = useMemo(
    () =>
      review.preguntas.filter(
        (q) => q.opcionSeleccionadaId !== null && q.esCorrecta === false,
      ),
    [review.preguntas],
  );

  const correctQuestions = useMemo(
    () =>
      review.preguntas.filter(
        (q) => q.opcionSeleccionadaId !== null && q.esCorrecta === true,
      ),
    [review.preguntas],
  );

  const blankQuestions = useMemo(
    () => review.preguntas.filter((q) => q.opcionSeleccionadaId === null),
    [review.preguntas],
  );

  const filteredQuestions = useMemo(() => {
    switch (filter) {
      case "falladas":
        return failedQuestions;
      case "acertadas":
        return correctQuestions;
      case "blancas":
        return blankQuestions;
      default:
        return review.preguntas;
    }
  }, [
    blankQuestions,
    correctQuestions,
    failedQuestions,
    filter,
    review.preguntas,
  ]);

  const filterOptions: Array<{
    key: ReviewFilter;
    label: string;
    count: number;
  }> = [
    { key: "todas", label: "Todas", count: review.preguntas.length },
    { key: "falladas", label: "Falladas", count: failedQuestions.length },
    { key: "acertadas", label: "Acertadas", count: correctQuestions.length },
    { key: "blancas", label: "En blanco", count: blankQuestions.length },
  ];

  function jumpToFailedQuestion(orden: number) {
    if (filter !== "todas" && filter !== "falladas") {
      setFilter("falladas");
    }
    requestAnimationFrame(() => {
      const el = document.getElementById(`review-q-${review.sesionId}-${orden}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  return (
    <section className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Corrección Oficial · {formatMadridDateClient(review.finEn)}
            </p>
            <h2 className="text-xl font-bold text-iudex-primary sm:text-2xl">
              {review.evaluacion.tituloVisible}
            </h2>
            {showStudentBanner && review.alumno ? (
              <p className="text-xs font-medium text-slate-600">
                Alumno/a:{" "}
                <strong className="text-slate-900">
                  {review.alumno.nombre}
                </strong>{" "}
                ({review.alumno.email})
              </p>
            ) : null}
          </div>
          <div className="w-full rounded-2xl bg-iudex-primary px-5 py-3 text-left text-white sm:w-auto sm:px-6 sm:text-right">
            <p className="text-xs opacity-80">
              Puntuación oficial · {review.puntuacion.cuerpoLabel}
            </p>
            <p className="text-3xl font-extrabold">
              {review.puntuacion.puntuacionOficial.toFixed(2)} /{" "}
              {Number.isInteger(review.puntuacion.puntuacionMaxima)
                ? review.puntuacion.puntuacionMaxima
                : review.puntuacion.puntuacionMaxima.toFixed(2)}{" "}
              pts
            </p>
            <p className="mt-0.5 text-[11px] opacity-85">
              {review.puntuacion.notaSobre10.toFixed(2)} / 10 ·{" "}
              {review.puntuacion.etiquetaCorta}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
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

        {failedQuestions.length > 0 ? (
          <div className="mt-5 rounded-xl border border-red-200 bg-red-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-red-900">
                Preguntas falladas ({failedQuestions.length}):
              </p>
              {filter !== "falladas" ? (
                <button
                  type="button"
                  onClick={() => setFilter("falladas")}
                  className="cursor-pointer text-xs font-semibold text-red-700 underline underline-offset-4 hover:text-red-900"
                >
                  Ver solo falladas
                </button>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {failedQuestions.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => jumpToFailedQuestion(q.orden)}
                  className="cursor-pointer rounded-md border border-red-300 bg-white px-2 py-0.5 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                >
                  #{q.orden}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-medium text-emerald-900">
            No hubo preguntas falladas en este intento.
          </div>
        )}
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

      <div
        role="tablist"
        aria-label="Filtrar preguntas de la revisión"
        className="flex items-center gap-2 overflow-x-auto border-b border-slate-200 pb-0"
      >
        {filterOptions.map((opt) => {
          const isSelected = filter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setFilter(opt.key)}
              className={`relative shrink-0 cursor-pointer px-4 py-2.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? "text-iudex-primary after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-iudex-primary"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}{" "}
              <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredQuestions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          No hay preguntas en esta categoría para este intento.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q) => {
            const stateLabel =
              q.opcionSeleccionadaId === null
                ? { text: "En blanco", cls: "bg-slate-100 text-slate-700" }
                : q.esCorrecta
                  ? { text: "Acertada", cls: "bg-emerald-100 text-emerald-800" }
                  : { text: "Fallada", cls: "bg-red-100 text-red-800" };

            return (
              <article
                key={q.id}
                id={`review-q-${review.sesionId}-${q.orden}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5 sm:flex-nowrap sm:gap-4">
                  <h3 className="text-sm font-semibold leading-relaxed text-slate-900">
                    {q.orden}. {q.enunciado}
                  </h3>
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
                        className={`flex flex-col items-start justify-between gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm sm:flex-row sm:items-center sm:gap-3 sm:px-4 ${tone}`}
                      >
                        <span>
                          <strong className="mr-2">
                            {OPTION_LETTERS[idx] ?? idx + 1})
                          </strong>
                          {opt.texto}
                        </span>
                        {isCorrect && isSelected ? (
                          <span className="shrink-0 text-xs font-semibold text-emerald-700">
                            ✓ Correcta (marcada)
                          </span>
                        ) : isCorrect ? (
                          <span className="shrink-0 text-xs font-semibold text-emerald-700">
                            ✓ Correcta
                          </span>
                        ) : isSelected ? (
                          <span className="shrink-0 text-xs font-semibold text-red-700">
                            ✗ Marcada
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
      )}

      {(onBackToHistory || onRepeat || backHref) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-3">
            {onBackToHistory ? (
              <button
                type="button"
                onClick={onBackToHistory}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                ← {backToHistoryLabel}
              </button>
            ) : null}
            {onRepeat ? (
              <button
                type="button"
                disabled={repeatBusy}
                onClick={onRepeat}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Repetir test
              </button>
            ) : null}
          </div>
          {backHref && backLabel ? (
            <Link
              href={backHref}
              className="rounded-xl bg-iudex-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-iudex-primary-hover"
            >
              {backLabel}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
