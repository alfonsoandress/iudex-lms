"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { EstadoSesionTarjetas } from "@/lib/flashcards/flashcard-service";

export interface SerializedApartadoOption {
  numero: number;
  titulo: string;
  totalTarjetas: number;
}

export interface SerializedFlashcardItem {
  id: string;
  orden: number;
  apartadoNumero: number;
  apartadoTitulo: string;
  subapartadoRuta: string | null;
  pregunta: string;
  respuesta: string;
  pista: string;
}

export interface SerializedRoundSummary {
  id: string;
  numeroRonda: number;
  totalTarjetas: number;
  respondidas: number;
  aciertos: number;
  fallos: number;
  pistasUsadas: number;
  completada: boolean;
  tasaAciertoPorcentaje: number | null;
  inicioEn: string;
  finEn: string | null;
}

export interface SerializedSessionState {
  id: string;
  mazoId: string;
  mazoTitulo: string;
  bloqueTitulo: string;
  temaNumero: number | null;
  temaTitulo: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  ordenAleatorio: boolean;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  rondaActual: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  inicioEn: string;
  finEn: string | null;
  rondas: SerializedRoundSummary[];
  rondaActiva: {
    id: string;
    numeroRonda: number;
    totalTarjetas: number;
    respondidas: number;
    aciertos: number;
    fallos: number;
    pistasUsadas: number;
    completada: boolean;
    tarjetasPendientes: SerializedFlashcardItem[];
    tarjetasFalladasCount: number;
  } | null;
}

export interface SerializedDeckHistoryItem {
  sesionId: string;
  apartadoNumero: number | null;
  apartadoTitulo: string | null;
  estado: EstadoSesionTarjetas;
  totalTarjetasIniciales: number;
  totalRondas: number;
  tarjetasPendientesAlCerrar: number;
  totalPistasUsadas: number;
  rondas: Array<{
    numeroRonda: number;
    totalTarjetas: number;
    aciertos: number;
    fallos: number;
    pistasUsadas: number;
    completada: boolean;
  }>;
  inicioEn: string;
  finEn: string | null;
}

export interface FlashcardStudyClientProps {
  deck: {
    id: string;
    slug: string;
    tituloVisible: string;
    bloqueTitulo: string;
    temaNumero: number | null;
    temaTitulo: string;
    totalTarjetas: number;
    apartados: SerializedApartadoOption[];
  };
  fixedApartadoNumero: number | null;
  fixedApartadoTitulo?: string | null;
  fixedTotalTarjetas?: number;
  initialActiveSessionId: string | null;
  initialHistory: SerializedDeckHistoryItem[];
  initialSession: SerializedSessionState | null;
  backToAllHref?: string;
  backToAllLabel?: string;
  teacherPracticeNotice?: boolean;
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function renderMultilineText(text: string) {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    return <p className="whitespace-pre-line">{text}</p>;
  }
  const hasBullets = lines.some((l) => l.trim().startsWith("•"));
  if (!hasBullets) {
    return (
      <div className="space-y-2">
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    );
  }
  return (
    <ul className="space-y-2 text-left">
      {lines.map((line, i) => {
        const isBullet = line.trim().startsWith("•");
        const clean = isBullet ? line.trim().slice(1).trim() : line.trim();
        return (
          <li key={i} className="flex items-start gap-2.5">
            {isBullet ? (
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-iudex-primary"
              />
            ) : null}
            <span>{clean}</span>
          </li>
        );
      })}
    </ul>
  );
}

function statusBadge(
  estado: EstadoSesionTarjetas,
  pendientes: number,
): { label: string; cls: string } {
  if (estado === "completada_100") {
    return {
      label: "Completada 100 %",
      cls: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200",
    };
  }
  if (estado === "finalizada_con_fallos") {
    return {
      label: `Finalizada (${pendientes} ${pendientes === 1 ? "fallo" : "fallos"} sin repetir)`,
      cls: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200",
    };
  }
  return {
    label: "En curso",
    cls: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200",
  };
}

export function FlashcardStudyClient({
  deck,
  fixedApartadoNumero,
  fixedApartadoTitulo = null,
  fixedTotalTarjetas,
  initialActiveSessionId,
  initialHistory,
  initialSession,
  backToAllHref = "/aula/tarjetas",
  backToAllLabel = "Ver todos los temas",
  teacherPracticeNotice = false,
}: FlashcardStudyClientProps) {
  const [ordenAleatorio, setOrdenAleatorio] = useState(false);
  const [session, setSession] = useState<SerializedSessionState | null>(
    initialSession,
  );
  const [history, setHistory] =
    useState<SerializedDeckHistoryItem[]>(initialHistory);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialActiveSessionId,
  );

  // Per-card interactive state
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState("");
  const [lastOutcome, setLastOutcome] = useState<"ok" | "fail" | null>(null);
  const cardRegionRef = useRef<HTMLDivElement | null>(null);

  const currentCard: SerializedFlashcardItem | null = useMemo(() => {
    if (!session || session.estado !== "en_progreso") return null;
    if (!session.rondaActiva || session.rondaActiva.completada) return null;
    return session.rondaActiva.tarjetasPendientes[0] ?? null;
  }, [session]);

  const isBetweenRounds = Boolean(
    session &&
      session.estado === "en_progreso" &&
      session.rondaActiva &&
      session.rondaActiva.completada &&
      session.rondaActiva.fallos > 0,
  );

  const isSessionFinished = Boolean(
    session &&
      (session.estado === "completada_100" ||
        session.estado === "finalizada_con_fallos"),
  );

  const refreshDeckHistory = useCallback(async () => {
    try {
      const res = await fetch(`/api/aula/tarjetas/${deck.id}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        sesionActivaId: string | null;
        historialSesiones: SerializedDeckHistoryItem[];
      };
      const scopedHistory = data.historialSesiones.filter(
        (h) => h.apartadoNumero === fixedApartadoNumero,
      );
      const scopedActive =
        scopedHistory.find((h) => h.estado === "en_progreso")?.sesionId ?? null;
      setActiveSessionId(scopedActive);
      setHistory(scopedHistory);
    } catch {
      // Ignore silent refresh error
    }
  }, [deck.id, fixedApartadoNumero]);

  const handleStartSession = useCallback(async () => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/aula/tarjetas/${deck.id}/sesiones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apartadoNumero: fixedApartadoNumero,
          ordenAleatorio,
        }),
      });
      if (!res.ok) {
        setErrorMsg("No se pudo iniciar la sesión de tarjetas.");
        return;
      }
      const data = (await res.json()) as { sesion: SerializedSessionState };
      setSession(data.sesion);
      setIsFlipped(false);
      setShowHint(false);
      setLastOutcome(null);
      setLiveStatus(
        `Sesión iniciada. Ronda 1 con ${data.sesion.totalTarjetasIniciales} tarjetas.`,
      );
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("sesion", data.sesion.id);
        window.history.replaceState(null, "", url.toString());
      }
    } finally {
      setStarting(false);
    }
  }, [deck.id, fixedApartadoNumero, ordenAleatorio]);

  const handleResumeSession = useCallback(async (sesionId: string) => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/aula/tarjetas/sesiones/${sesionId}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        setErrorMsg("No se pudo reanudar la sesión.");
        return;
      }
      const data = (await res.json()) as { sesion: SerializedSessionState };
      setSession(data.sesion);
      setIsFlipped(false);
      setShowHint(false);
      setLastOutcome(null);
      setLiveStatus(`Sesión reanudada en Ronda ${data.sesion.rondaActual}.`);
    } finally {
      setStarting(false);
    }
  }, []);

  const handleFlip = useCallback(() => {
    if (!currentCard || submitting) return;
    setIsFlipped((prev) => {
      const next = !prev;
      setLiveStatus(
        next
          ? "Respuesta mostrada. Pulsa flecha izquierda si fallaste o flecha derecha si acertaste."
          : "Pregunta mostrada.",
      );
      return next;
    });
  }, [currentCard, submitting]);

  const handleRequestHint = useCallback(() => {
    if (!currentCard || submitting) return;
    if (!showHint) {
      setShowHint(true);
      setLiveStatus(`Pista mostrada: ${currentCard.pista}`);
    }
  }, [currentCard, showHint, submitting]);

  const handleEvaluate = useCallback(
    async (acertada: boolean) => {
      if (!session || !currentCard || !isFlipped || submitting) return;
      setSubmitting(true);
      setErrorMsg(null);
      setLastOutcome(acertada ? "ok" : "fail");
      try {
        const res = await fetch(
          `/api/aula/tarjetas/sesiones/${session.id}/respuestas`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tarjetaId: currentCard.id,
              acertada,
              pistaUsada: showHint,
            }),
          },
        );
        if (!res.ok) {
          setErrorMsg("Error al guardar tu respuesta. Inténtalo de nuevo.");
          return;
        }
        const data = (await res.json()) as { sesion: SerializedSessionState };
        setSession(data.sesion);
        setIsFlipped(false);
        setShowHint(false);

        const nextCard = data.sesion.rondaActiva?.tarjetasPendientes[0];
        if (data.sesion.estado === "completada_100") {
          setLiveStatus(
            "¡Enhorabuena! Has completado todas las tarjetas sin fallos.",
          );
          void refreshDeckHistory();
        } else if (data.sesion.rondaActiva?.completada) {
          setLiveStatus(
            `Ronda ${data.sesion.rondaActiva.numeroRonda} finalizada con ${data.sesion.rondaActiva.fallos} fallos.`,
          );
          void refreshDeckHistory();
        } else if (nextCard) {
          const idx = (data.sesion.rondaActiva?.respondidas ?? 0) + 1;
          const total = data.sesion.rondaActiva?.totalTarjetas ?? 0;
          setLiveStatus(
            `${acertada ? "Marcada como acertada" : "Marcada como fallada"}. Siguiente tarjeta ${idx} de ${total}.`,
          );
        }
      } finally {
        setSubmitting(false);
      }
    },
    [currentCard, isFlipped, refreshDeckHistory, session, showHint, submitting],
  );

  const handleStartNextRound = useCallback(async () => {
    if (!session || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/aula/tarjetas/sesiones/${session.id}/siguiente-ronda`,
        { method: "POST" },
      );
      if (!res.ok) {
        setErrorMsg("No se pudo iniciar la siguiente ronda de repaso.");
        return;
      }
      const data = (await res.json()) as { sesion: SerializedSessionState };
      setSession(data.sesion);
      setIsFlipped(false);
      setShowHint(false);
      setLastOutcome(null);
      setLiveStatus(
        `Ronda ${data.sesion.rondaActual} iniciada con ${data.sesion.rondaActiva?.totalTarjetas ?? 0} preguntas falladas.`,
      );
    } finally {
      setSubmitting(false);
    }
  }, [session, submitting]);

  const handleFinalizeSession = useCallback(async () => {
    if (!session || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/aula/tarjetas/sesiones/${session.id}/finalizar`,
        { method: "POST" },
      );
      if (!res.ok) {
        setErrorMsg("No se pudo finalizar la sesión.");
        return;
      }
      const data = (await res.json()) as { sesion: SerializedSessionState };
      setSession(data.sesion);
      setIsFlipped(false);
      setShowHint(false);
      setLiveStatus("Sesión finalizada y registrada.");
      void refreshDeckHistory();
    } finally {
      setSubmitting(false);
    }
  }, [refreshDeckHistory, session, submitting]);

  const handleBackToSelector = useCallback(() => {
    setSession(null);
    setIsFlipped(false);
    setShowHint(false);
    setLastOutcome(null);
    setErrorMsg(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("sesion");
      window.history.replaceState(null, "", url.toString());
    }
    void refreshDeckHistory();
  }, [refreshDeckHistory]);

  // Global study keyboard shortcuts:
  // Space / ArrowDown -> flip card
  // P -> reveal hint
  // ArrowLeft -> mark failed (when flipped)
  // ArrowRight -> mark mastered (when flipped)
  // Enter -> start next round when on between-rounds prompt
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (isBetweenRounds) {
        if (e.key === "Enter") {
          e.preventDefault();
          void handleStartNextRound();
        }
        return;
      }

      if (!currentCard || submitting) return;

      if (e.key === " " || e.code === "Space" || e.key === "ArrowDown") {
        // Prevent double-trigger if a native button is currently focused on Space
        if (
          (e.key === " " || e.code === "Space") &&
          target &&
          target.tagName === "BUTTON"
        ) {
          return;
        }
        e.preventDefault();
        handleFlip();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        handleRequestHint();
      } else if (e.key === "ArrowLeft" && isFlipped) {
        e.preventDefault();
        void handleEvaluate(false);
      } else if (e.key === "ArrowRight" && isFlipped) {
        e.preventDefault();
        void handleEvaluate(true);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    currentCard,
    handleEvaluate,
    handleFlip,
    handleRequestHint,
    handleStartNextRound,
    isBetweenRounds,
    isFlipped,
    submitting,
  ]);

  const selectedCount = useMemo(() => {
    if (typeof fixedTotalTarjetas === "number") return fixedTotalTarjetas;
    if (fixedApartadoNumero === null) return deck.totalTarjetas;
    return (
      deck.apartados.find((a) => a.numero === fixedApartadoNumero)
        ?.totalTarjetas ?? 0
    );
  }, [
    deck.apartados,
    deck.totalTarjetas,
    fixedApartadoNumero,
    fixedTotalTarjetas,
  ]);

  const fixedScopeHeading =
    fixedApartadoNumero !== null
      ? `Apartado ${fixedApartadoNumero}${fixedApartadoTitulo ? `. ${fixedApartadoTitulo}` : ""}`
      : `Tema completo (${deck.temaTitulo})`;

  // =========================================================================
  // VIEW 1: ACTIVE STUDY SESSION (CARD PLAYER / ROUND PROMPT / SUMMARY)
  // =========================================================================
  if (session) {
    const scopeLabel =
      session.apartadoNumero !== null
        ? `Apartado ${session.apartadoNumero}. ${session.apartadoTitulo ?? ""}`
        : "Tema completo";

    const round = session.rondaActiva;
    const progressIndex = round
      ? Math.min(round.respondidas + (currentCard ? 1 : 0), round.totalTarjetas)
      : 0;
    const progressPct =
      round && round.totalTarjetas > 0
        ? Math.round((round.respondidas / round.totalTarjetas) * 100)
        : 100;

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveStatus}
        </div>

        {/* Session top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs sm:px-5 sm:py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-iudex-primary/10 px-2.5 py-0.5 text-xs font-bold text-iudex-primary">
                Ronda {session.rondaActual}
              </span>
              <span className="truncate text-xs font-medium text-slate-500">
                {session.temaTitulo} · {scopeLabel}
              </span>
            </div>
            {round && currentCard ? (
              <p className="mt-1 text-sm font-semibold text-slate-900">
                Tarjeta {progressIndex} de {round.totalTarjetas}
              </p>
            ) : null}
          </div>

          <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-3">
            {round ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold sm:gap-2">
                <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-800 sm:px-2.5 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
                  ✓ {round.aciertos}
                </span>
                <span className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-rose-800 sm:px-2.5 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
                  ✗ {round.fallos}
                </span>
                <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-amber-800 sm:px-2.5 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
                  Pistas: {round.pistasUsadas}
                </span>
              </div>
            ) : null}

            {session.estado === "en_progreso" ? (
              <button
                type="button"
                onClick={() => void handleFinalizeSession()}
                disabled={submitting}
                className="min-h-9 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:min-h-0"
              >
                Finalizar sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBackToSelector}
                className="min-h-9 cursor-pointer rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:min-h-0"
              >
                Volver al tema
              </button>
            )}
          </div>
        </div>

        {/* Round progress bar */}
        {round && !isSessionFinished ? (
          <div className="space-y-1">
            <div
              role="progressbar"
              aria-label={`Progreso de la ronda ${round.numeroRonda}`}
              aria-valuenow={round.respondidas}
              aria-valuemin={0}
              aria-valuemax={round.totalTarjetas}
              className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
            >
              <div
                className="h-full rounded-full bg-iudex-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>
                {round.respondidas} de {round.totalTarjetas} respondidas en esta
                ronda
              </span>
              <span>{progressPct}%</span>
            </div>
          </div>
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        ) : null}

        {/* ACTIVE FLASHCARD STAGE */}
        {currentCard ? (
          <div ref={cardRegionRef} className="space-y-5">
            <div className="flashcard-stage">
              <div
                className={`flashcard-inner ${isFlipped ? "is-flipped" : ""}`}
              >
                {/* FRONT FACE: QUESTION */}
                <section
                  aria-label="Anverso de la tarjeta: pregunta"
                  aria-hidden={isFlipped}
                  className="flashcard-face flashcard-face-front flex min-h-[290px] flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-md sm:min-h-[360px] sm:p-10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                      <span className="shrink-0 font-bold text-iudex-primary">
                        Ap. {currentCard.apartadoNumero}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate sm:max-w-md">
                        {currentCard.subapartadoRuta ??
                          currentCard.apartadoTitulo}
                      </span>
                    </span>
                    <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Pregunta #{currentCard.orden}
                    </span>
                  </div>

                  <div
                    onClick={handleFlip}
                    className="my-6 flex flex-1 cursor-pointer flex-col items-center justify-center text-center sm:my-8"
                  >
                    <div className="max-w-2xl text-lg leading-relaxed font-semibold text-slate-900 sm:text-2xl">
                      {renderMultilineText(currentCard.pregunta)}
                    </div>

                    {showHint ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-5 w-full max-w-xl rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-left text-sm text-amber-950 sm:mt-6 sm:px-5 sm:py-3.5 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100"
                      >
                        <p className="text-[11px] font-bold tracking-wider text-amber-700 uppercase dark:text-amber-300">
                          Pista
                        </p>
                        <p className="mt-1 leading-relaxed">
                          {currentCard.pista}
                        </p>
                      </div>
                    ) : null}

                    <p className="mt-4 text-[11px] font-medium text-slate-400 sm:hidden">
                      Toca la tarjeta para girar y ver la respuesta
                    </p>
                  </div>

                  <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:pt-5">
                    <button
                      type="button"
                      onClick={handleRequestHint}
                      disabled={showHint || submitting}
                      tabIndex={isFlipped ? -1 : 0}
                      className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:cursor-default disabled:opacity-60 sm:min-h-10 sm:w-auto dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        className="h-4 w-4"
                      >
                        <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z" />
                      </svg>
                      {showHint ? "Pista activada" : "Pedir pista"}
                      <kbd className="hidden rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-amber-900 sm:inline dark:bg-slate-900/60 dark:text-amber-200">
                        P
                      </kbd>
                    </button>

                    <button
                      type="button"
                      onClick={handleFlip}
                      disabled={submitting}
                      tabIndex={isFlipped ? -1 : 0}
                      className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-iudex-primary px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover sm:min-h-11 sm:w-auto"
                    >
                      Mostrar respuesta
                      <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white sm:inline">
                        Espacio
                      </kbd>
                      <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white sm:inline">
                        ↓
                      </kbd>
                    </button>
                  </div>
                </section>

                {/* BACK FACE: ANSWER + SELF-EVALUATION */}
                <section
                  aria-label="Reverso de la tarjeta: respuesta correcta y autoevaluación"
                  aria-hidden={!isFlipped}
                  className="flashcard-face flashcard-face-back flex min-h-[290px] flex-col justify-between rounded-3xl border-2 border-iudex-primary/30 bg-white p-5 shadow-md sm:min-h-[360px] sm:p-10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-iudex-primary/10 px-3 py-1 text-xs font-semibold text-iudex-primary">
                      Respuesta correcta · #{currentCard.orden}
                    </span>
                    {showHint ? (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
                        Con pista
                      </span>
                    ) : null}
                  </div>

                  <div className="my-5 flex flex-1 flex-col justify-center space-y-4 sm:my-6 sm:space-y-5">
                    <p className="border-l-2 border-slate-200 pl-3 text-xs text-slate-500 sm:text-sm">
                      {currentCard.pregunta}
                    </p>
                    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-sm leading-relaxed font-medium text-slate-900 sm:p-5 sm:text-lg">
                      {renderMultilineText(currentCard.respuesta)}
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-4 sm:pt-5">
                    <p className="text-center text-xs font-medium text-slate-500">
                      Evalúa tu respuesta para avanzar automáticamente:
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => void handleEvaluate(false)}
                        disabled={submitting || !isFlipped}
                        tabIndex={isFlipped ? 0 : -1}
                        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-3 py-3 text-xs font-bold text-rose-800 transition hover:bg-rose-100 disabled:opacity-50 sm:gap-2.5 sm:px-5 sm:text-sm dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-950/80"
                      >
                        <kbd className="hidden rounded bg-white/90 px-2 py-0.5 font-mono text-xs font-bold text-rose-800 shadow-2xs sm:inline dark:bg-slate-900/70 dark:text-rose-200">
                          ←
                        </kbd>
                        <span>✗ Fallada</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleEvaluate(true)}
                        disabled={submitting || !isFlipped}
                        tabIndex={isFlipped ? 0 : -1}
                        className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 sm:gap-2.5 sm:px-5 sm:text-sm dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-950/80"
                      >
                        <span>✓ Acertada</span>
                        <kbd className="hidden rounded bg-white/90 px-2 py-0.5 font-mono text-xs font-bold text-emerald-800 shadow-2xs sm:inline dark:bg-slate-900/70 dark:text-emerald-200">
                          →
                        </kbd>
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            </div>

            {/* Keyboard shortcuts legend (desktop) */}
            <div className="hidden flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  P
                </kbd>
                Pista
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  Espacio
                </kbd>
                /
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  ↓
                </kbd>
                Girar tarjeta
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  ←
                </kbd>
                Fallada
              </span>
              <span className="inline-flex items-center gap-1.5">
                <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  →
                </kbd>
                Acertada
              </span>
              {lastOutcome ? (
                <span
                  className={`font-semibold ${lastOutcome === "ok" ? "text-emerald-700" : "text-rose-700"}`}
                >
                  Última: {lastOutcome === "ok" ? "✓ Acertada" : "✗ Fallada"}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* BETWEEN-ROUNDS PROMPT (REPEAT ONLY FAILED CARDS) */}
        {isBetweenRounds && round ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-md sm:p-8">
            <div className="text-center">
              <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                Fin de la Ronda {round.numeroRonda}
              </span>
              <h2 className="mt-3 text-2xl font-bold text-slate-900">
                Has acertado {round.aciertos} de {round.totalTarjetas} tarjetas
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
                Te quedan{" "}
                <strong className="text-rose-700">
                  {round.fallos}{" "}
                  {round.fallos === 1
                    ? "pregunta fallada"
                    : "preguntas falladas"}
                </strong>
                . ¿Quieres iniciar la{" "}
                <strong>Ronda {round.numeroRonda + 1}</strong> practicando
                únicamente las falladas hasta llegar al 100 %?
              </p>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-center sm:p-4 dark:border-emerald-800/50 dark:bg-emerald-950/40">
                <p className="text-[11px] font-medium text-emerald-700 sm:text-xs dark:text-emerald-300">
                  Aciertos R{round.numeroRonda}
                </p>
                <p className="mt-1 text-xl font-bold text-emerald-900 sm:text-2xl dark:text-emerald-100">
                  {round.aciertos}
                </p>
              </div>
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 text-center sm:p-4 dark:border-rose-800/50 dark:bg-rose-950/40">
                <p className="text-[11px] font-medium text-rose-700 sm:text-xs dark:text-rose-300">
                  Fallos
                </p>
                <p className="mt-1 text-xl font-bold text-rose-900 sm:text-2xl dark:text-rose-100">
                  {round.fallos}
                </p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-center sm:p-4 dark:border-amber-800/50 dark:bg-amber-950/40">
                <p className="text-[11px] font-medium text-amber-700 sm:text-xs dark:text-amber-300">
                  Pistas
                </p>
                <p className="mt-1 text-xl font-bold text-amber-900 sm:text-2xl dark:text-amber-100">
                  {round.pistasUsadas}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => void handleStartNextRound()}
                disabled={submitting}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-iudex-primary px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover disabled:opacity-50"
              >
                Repetir solo las {round.fallos} falladas (Ronda{" "}
                {round.numeroRonda + 1})
                <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[11px] sm:inline">
                  Enter
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => void handleFinalizeSession()}
                disabled={submitting}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Finalizar sesión sin repetir fallos
              </button>
            </div>
          </section>
        ) : null}

        {/* FINAL SESSION SUMMARY */}
        {isSessionFinished ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-md sm:p-8">
            <div className="text-center">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${
                  statusBadge(
                    session.estado,
                    session.tarjetasPendientesAlCerrar,
                  ).cls
                }`}
              >
                {
                  statusBadge(
                    session.estado,
                    session.tarjetasPendientesAlCerrar,
                  ).label
                }
              </span>
              <h2 className="mt-3 text-2xl font-bold text-slate-900">
                {session.estado === "completada_100"
                  ? "¡100 % completado!"
                  : "Sesión finalizada con fallos pendientes"}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                {session.estado === "completada_100"
                  ? `Has dominado las ${session.totalTarjetasIniciales} tarjetas en ${session.totalRondas} ${session.totalRondas === 1 ? "ronda" : "rondas"}.`
                  : `Cerraste la sesión tras ${session.totalRondas} ${session.totalRondas === 1 ? "ronda" : "rondas"} dejando ${session.tarjetasPendientesAlCerrar} ${session.tarjetasPendientesAlCerrar === 1 ? "pregunta" : "preguntas"} sin repasar.`}
              </p>
            </div>

            {/* Round-by-round breakdown table */}
            <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Evolución por rondas de la sesión de tarjetas dinámicas
                </caption>
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Ronda
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Tarjetas
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Aciertos
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Fallos
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Pistas
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Precisión
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {session.rondas.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        Ronda {r.numeroRonda}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {r.totalTarjetas}
                      </td>
                      <td className="px-4 py-3 font-semibold text-emerald-700">
                        {r.aciertos}
                      </td>
                      <td className="px-4 py-3 font-semibold text-rose-700">
                        {r.fallos}
                      </td>
                      <td className="px-4 py-3 text-amber-700">
                        {r.pistasUsadas}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {r.tasaAciertoPorcentaje !== null
                          ? `${r.tasaAciertoPorcentaje.toFixed(1)} %`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleBackToSelector}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-iudex-primary px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover"
              >
                Repetir esta sesión
              </button>
              <Link
                href={backToAllHref}
                className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {backToAllLabel}
              </Link>
            </div>
          </section>
        ) : null}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: DECK LOBBY (DIRECT START FOR THE SELECTED APARTADO OR FULL TOPIC)
  // =========================================================================
  return (
    <div className="space-y-8">
      {teacherPracticeNotice ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-3.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
          <strong className="font-bold">Modo práctica docente:</strong> puedes
          realizar estas tarjetas con las mismas mecánicas que el alumnado
          (pistas, teclado y rondas de fallos). Tus sesiones se guardan en tu
          historial personal y <strong>no alteran</strong> las estadísticas ni
          los resultados de tus alumnos.
        </div>
      ) : null}

      {/* Resume active session banner */}
      {activeSessionId ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sky-200 bg-sky-50/80 px-5 py-4 dark:border-sky-800/60 dark:bg-sky-950/40">
          <div>
            <p className="text-sm font-bold text-sky-950 dark:text-sky-100">
              Tienes una sesión en curso en {fixedScopeHeading}
            </p>
            <p className="text-xs text-sky-800 dark:text-sky-300">
              Puedes retomarla exactamente donde la dejaste sin perder tu
              progreso ni tus rondas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleResumeSession(activeSessionId)}
            disabled={starting}
            className="cursor-pointer rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-800 disabled:opacity-50"
          >
            Reanudar sesión →
          </button>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* Session Start Card (no internal apartado picker) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold tracking-wider text-iudex-primary uppercase">
              {fixedApartadoNumero !== null
                ? "Apartado seleccionado"
                : "Mazo completo del tema"}
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {fixedScopeHeading}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedCount} tarjetas en este bloque · Mismo banco de preguntas
              que el documento PDF de Preguntas y Respuestas.
            </p>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={ordenAleatorio}
              onChange={(e) => setOrdenAleatorio(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-iudex-primary"
            />
            Barajar orden aleatorio
          </label>
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
          <div className="hidden text-xs text-slate-500 sm:block">
            Atajos durante el estudio:{" "}
            <strong className="text-slate-700">P</strong> pista ·{" "}
            <strong className="text-slate-700">Espacio / ↓</strong> girar ·{" "}
            <strong className="text-slate-700">←</strong> fallada ·{" "}
            <strong className="text-slate-700">→</strong> acertada
          </div>

          <button
            type="button"
            onClick={() => void handleStartSession()}
            disabled={starting || selectedCount === 0}
            className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-iudex-primary px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-iudex-primary-hover disabled:opacity-50 sm:min-h-11 sm:w-auto"
          >
            {starting
              ? "Preparando sesión…"
              : `Comenzar estudio (${selectedCount} tarjetas) →`}
          </button>
        </div>
      </section>

      {/* Personal History on this Scope */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          Tus sesiones recientes aquí
        </h2>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Aún no has completado ninguna sesión de tarjetas dinámicas en este
            bloque.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">
                Historial de sesiones del alumno en {deck.tituloVisible}
              </caption>
              <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th scope="col" className="px-3 py-2.5">
                    Fecha
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Selección
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Evolución por rondas
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Pistas
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Acción
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => {
                  const badge = statusBadge(
                    h.estado,
                    h.tarjetasPendientesAlCerrar,
                  );
                  return (
                    <tr key={h.sesionId} className="hover:bg-slate-50/70">
                      <td className="px-3 py-3 whitespace-nowrap text-slate-600">
                        {formatDateTime(h.inicioEn)}
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-900">
                        {h.apartadoNumero !== null
                          ? `Apartado ${h.apartadoNumero}`
                          : "Tema completo"}{" "}
                        <span className="text-slate-400">
                          ({h.totalTarjetasIniciales})
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {h.rondas.map((r) => (
                            <span
                              key={r.numeroRonda}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                            >
                              R{r.numeroRonda}: {r.aciertos}/{r.totalTarjetas}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-medium text-amber-700">
                        {h.totalPistasUsadas}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {h.estado === "en_progreso" ? (
                          <button
                            type="button"
                            onClick={() => void handleResumeSession(h.sesionId)}
                            className="cursor-pointer font-semibold text-iudex-primary hover:underline"
                          >
                            Reanudar →
                          </button>
                        ) : (
                          <span className="text-slate-400">Registrada</span>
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
