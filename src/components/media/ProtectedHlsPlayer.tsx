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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(initialDurationSeconds ?? 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
            "Tu navegador de escritorio no soporta reproducción HLS protegida.",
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
      }
    },
    [skipBy, togglePlayPause],
  );

  return (
    <section
      aria-label={`Reproductor de vídeo: ${title}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-iudex-primary/40 print:hidden"
    >
      <div className="relative overflow-hidden rounded-xl bg-slate-950">
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload noplaybackrate"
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
              "No se pudo reproducir el archivo HLS. Verifica que el vídeo esté disponible en el servidor.",
            );
            setStatus("error");
          }}
          className="aspect-video w-full bg-slate-950"
        />

        <DynamicWatermarkOverlay
          email={watermarkEmail}
          dni={watermarkDni}
          variant="dark"
        />

        {status === "loading" ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/60 text-sm font-medium text-white">
            Cargando transmisión HLS protegida...
          </div>
        ) : null}
      </div>

      {status === "error" && errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? "Pausar vídeo" : "Reproducir vídeo"}
            className="rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover"
          >
            {isPlaying ? "Pausar" : "Reproducir"}
          </button>

          <button
            type="button"
            onClick={() => skipBy(-SKIP_DELTA_SECONDS)}
            aria-label="Retroceder 10 segundos"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            −10 s
          </button>

          <button
            type="button"
            onClick={() => skipBy(SKIP_DELTA_SECONDS)}
            aria-label="Avanzar 10 segundos"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            +10 s
          </button>

          <span className="ml-2 font-mono text-xs text-slate-600">
            {formatPlaybackTime(currentTime)} / {formatPlaybackTime(duration)}
          </span>
        </div>

        <div
          role="group"
          aria-label="Velocidad de reproducción"
          className="flex items-center gap-1.5"
        >
          <span className="mr-1 text-xs font-medium text-slate-500">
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
                    ? "rounded-lg bg-iudex-primary px-2.5 py-1 text-xs font-semibold text-white"
                    : "rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                }
              >
                {rate}x
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Atajos de teclado: <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">Espacio</kbd>{" "}
        reproducir/pausar · <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">←</kbd> /{" "}
        <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">→</kbd> saltar ±10 s.
      </p>
    </section>
  );
}
