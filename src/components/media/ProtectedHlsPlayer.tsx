"use client";

import Hls from "hls.js";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  clampPlaybackTime,
  formatPlaybackTime,
  PLAYBACK_RATES,
  SKIP_DELTA_SECONDS,
  type PlaybackRate,
} from "@/lib/media/playback-controls";
import { DynamicWatermarkOverlay } from "./DynamicWatermarkOverlay";

export interface ProtectedHlsPlayerProps {
  materialId: string;
  title: string;
  initialDurationSeconds: number | null;
  watermarkEmail: string;
  watermarkDni: string | null;
  sourceMode?: "hls" | "mp4";
}

/**
 * Protected video player supporting both fragmented HLS (.m3u8 via hls.js / Safari)
 * and local MP4 streaming with pedagogical speed/skip controls and user watermark.
 */
export function ProtectedHlsPlayer({
  materialId,
  title,
  initialDurationSeconds,
  watermarkEmail,
  watermarkDni,
  sourceMode = "hls",
}: ProtectedHlsPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(initialDurationSeconds ?? 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleFsChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Browser blocked fullscreen request outside user gesture
    }
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    const manifestUrl = `/api/aula/materiales/${encodeURIComponent(materialId)}/hls/index.m3u8`;
    const mp4Url = `/api/aula/materiales/${encodeURIComponent(materialId)}/archivo`;
    let hlsInstance: Hls | null = null;
    let active = true;

    if (sourceMode === "mp4") {
      video.src = mp4Url;
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = manifestUrl;
    } else if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        xhrSetup: (xhr) => {
          xhr.withCredentials = true;
        },
      });
      hlsInstance = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (active) {
          setStatus("ready");
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!active || !data.fatal) {
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setErrorMessage(
            "No se pudo cargar el flujo de vídeo protegido. Comprueba tu sesión e inténtalo de nuevo.",
          );
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        } else {
          setErrorMessage("Error inesperado al decodificar el vídeo HLS.");
        }
        setStatus("error");
      });

      hls.loadSource(manifestUrl);
      hls.attachMedia(video);
    } else {
      queueMicrotask(() => {
        if (active) {
          setErrorMessage(
            "Tu navegador no soporta reproducción HLS protegida.",
          );
          setStatus("error");
        }
      });
    }

    return () => {
      active = false;
      if (hlsInstance) {
        hlsInstance.destroy();
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [materialId, sourceMode]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const skipBy = useCallback((deltaSeconds: number) => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const target = clampPlaybackTime(
      video.currentTime,
      deltaSeconds,
      video.duration,
    );
    video.currentTime = target;
    setCurrentTime(target);
  }, []);

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "j") {
        event.preventDefault();
        skipBy(-SKIP_DELTA_SECONDS);
      } else if (event.key === "ArrowRight" || event.key.toLowerCase() === "l") {
        event.preventDefault();
        skipBy(SKIP_DELTA_SECONDS);
      } else if (event.key === " " || event.key.toLowerCase() === "k") {
        if (event.target instanceof HTMLButtonElement) {
          return;
        }
        event.preventDefault();
        togglePlayPause();
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        void toggleFullscreen();
      }
    },
    [skipBy, toggleFullscreen, togglePlayPause],
  );

  return (
    <section
      ref={containerRef}
      aria-label={`Reproductor de vídeo: ${title}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className={
        isFullscreen
          ? "flex h-dvh w-dvw flex-col gap-3 bg-slate-950 p-3 outline-none select-none sm:p-4 print:hidden"
          : "space-y-3 outline-none select-none sm:space-y-4 print:hidden"
      }
    >
      <div
        className={`flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 shadow-sm sm:gap-3 sm:px-4 sm:py-3 ${
          isFullscreen
            ? "border-slate-800 bg-slate-900 text-slate-100"
            : "border-slate-200 bg-white text-slate-700"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? "Pausar vídeo" : "Reproducir vídeo"}
            className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover sm:min-h-0"
          >
            {isPlaying ? "Pausar" : "Reproducir"}
          </button>

          <button
            type="button"
            onClick={() => skipBy(-SKIP_DELTA_SECONDS)}
            aria-label="Retroceder 10 segundos"
            className={`min-h-9 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition sm:min-h-0 ${
              isFullscreen
                ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            −10 s
          </button>

          <button
            type="button"
            onClick={() => skipBy(SKIP_DELTA_SECONDS)}
            aria-label="Avanzar 10 segundos"
            className={`min-h-9 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition sm:min-h-0 ${
              isFullscreen
                ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            +10 s
          </button>

          <span
            className={`ml-1 font-mono text-xs sm:ml-2 ${
              isFullscreen ? "text-slate-300" : "text-slate-600"
            }`}
          >
            {formatPlaybackTime(currentTime)} / {formatPlaybackTime(duration)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div
            role="group"
            aria-label="Velocidad de reproducción"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span
              className={`mr-1 hidden text-xs font-medium sm:inline ${
                isFullscreen ? "text-slate-400" : "text-slate-500"
              }`}
            >
              Velocidad:
            </span>
            {PLAYBACK_RATES.map((rate) => {
              const active = playbackRate === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPlaybackRate(rate)}
                  className={
                    active
                      ? "min-h-8 cursor-pointer rounded-lg bg-iudex-primary px-2.5 py-1 text-xs font-semibold text-white sm:min-h-0"
                      : isFullscreen
                        ? "min-h-8 cursor-pointer rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:min-h-0"
                        : "min-h-8 cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:min-h-0"
                  }
                >
                  {rate}x
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover sm:min-h-0"
          >
            {isFullscreen ? "Salir (Esc)" : "⛶ Pantalla completa"}
          </button>
        </div>
      </div>

      {status === "error" && errorMessage ? (
        <div
          role="alert"
          className="shrink-0 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <div
        className={`relative overflow-hidden rounded-2xl border bg-slate-950 shadow-sm ${
          isFullscreen
            ? "flex min-h-0 flex-1 items-center justify-center border-slate-800"
            : "border-slate-200"
        }`}
      >
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload noplaybackrate nofullscreen"
          disablePictureInPicture
          onLoadedMetadata={(event) => {
            const mediaDuration = event.currentTarget.duration;
            if (Number.isFinite(mediaDuration) && mediaDuration > 0) {
              setDuration(mediaDuration);
            }
            setStatus("ready");
          }}
          onCanPlay={() => setStatus("ready")}
          onTimeUpdate={(event) => {
            setCurrentTime(event.currentTarget.currentTime);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onError={() => {
            setErrorMessage(
              "No se pudo reproducir el archivo de vídeo. Verifica que esté disponible en el servidor.",
            );
            setStatus("error");
          }}
          className={
            isFullscreen
              ? "h-full w-full bg-slate-950 object-contain"
              : "aspect-video w-full bg-slate-950"
          }
        />

        <DynamicWatermarkOverlay email={watermarkEmail} dni={watermarkDni} />

        {status === "loading" ? (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-slate-950/60 text-sm font-medium text-white">
            Cargando transmisión de vídeo protegida...
          </div>
        ) : null}
      </div>

      <p
        className={`hidden shrink-0 text-center text-xs sm:block ${
          isFullscreen ? "text-slate-400" : "text-slate-500"
        }`}
      >
        Atajos de teclado:{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">
          Espacio
        </kbd>{" "}
        reproducir/pausar ·{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">
          ←
        </kbd>{" "}
        /{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">
          →
        </kbd>{" "}
        saltar ±10 s ·{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">
          F
        </kbd>{" "}
        pantalla completa (mantiene marca de agua).
      </p>
    </section>
  );
}
