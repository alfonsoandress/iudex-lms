"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DynamicWatermarkOverlay } from "./DynamicWatermarkOverlay";

export interface ProtectedPdfViewerProps {
  materialId: string;
  title: string;
  watermarkEmail: string;
  watermarkDni: string | null;
  initialFitMode?: FitMode;
}

type FitMode = "custom" | "fit-width" | "fit-height";

const ZOOM_LEVELS = [0.85, 1, 1.25, 1.5, 1.75] as const;

/**
 * Renders an authorized PDF exclusively onto a virtualized single-page <canvas>
 * with fullscreen mode, fit-to-width / fit-to-height controls, instant cached
 * page turns, keyboard shortcuts, and nominal watermark.
 */
export function ProtectedPdfViewer({
  materialId,
  title,
  watermarkEmail,
  watermarkDni,
  initialFitMode = "custom",
}: ProtectedPdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfBytesRef = useRef<{ materialId: string; bytes: Uint8Array } | null>(
    null,
  );
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState<number>(1.25);
  const [fitMode, setFitMode] = useState<FitMode>(() =>
    initialFitMode === "custom" &&
    typeof window !== "undefined" &&
    window.innerWidth < 768
      ? "fit-width"
      : initialFitMode,
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageVersion, setStageVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement === container) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser policy; ignore gracefully.
    }
  }, []);

  useEffect(() => {
    function handleFullscreenChange() {
      const nextFs =
        document.fullscreenElement === containerRef.current &&
        containerRef.current !== null;
      setIsFullscreen(nextFs);
      setStageVersion((v) => v + 1);
    }
    function handleResize() {
      setStageVersion((v) => v + 1);
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "p" || event.key.toLowerCase() === "s")
      ) {
        event.preventDefault();
        return;
      }

      if (
        event.key === "ArrowRight" ||
        event.key === "ArrowDown" ||
        event.key === "PageDown" ||
        event.key === " "
      ) {
        event.preventDefault();
        setPageNumber((prev) =>
          numPages > 0 ? Math.min(prev + 1, numPages) : prev,
        );
      } else if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowUp" ||
        event.key === "PageUp"
      ) {
        event.preventDefault();
        setPageNumber((prev) => Math.max(prev - 1, 1));
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        void toggleFullscreen();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [numPages, toggleFullscreen]);

  useEffect(() => {
    let cancelled = false;
    let renderTaskCancel: (() => void) | null = null;
    let destroyDoc: (() => Promise<void>) | null = null;

    async function renderDocument() {
      setLoading(true);
      setError(null);

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        let sourceBytes: Uint8Array;
        if (pdfBytesRef.current?.materialId === materialId) {
          sourceBytes = pdfBytesRef.current.bytes.slice();
        } else {
          const response = await fetch(
            `/api/aula/materiales/${materialId}/archivo`,
            { cache: "no-store" },
          );
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          const fetched = new Uint8Array(await response.arrayBuffer());
          pdfBytesRef.current = { materialId, bytes: fetched };
          sourceBytes = fetched.slice();
        }

        if (cancelled) return;

        const loadingTask = pdfjs.getDocument({ data: sourceBytes });
        destroyDoc = () => loadingTask.destroy();
        const pdfDoc = await loadingTask.promise;

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setNumPages(pdfDoc.numPages);
        const safePage = Math.min(Math.max(pageNumber, 1), pdfDoc.numPages);
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext("2d");
        if (!context) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const stage = stageRef.current;
        let effectiveScale = zoom;

        if (fitMode === "fit-width" && stage && baseViewport.width > 0) {
          const horizontalPadding = stage.clientWidth < 640 ? 16 : 48;
          const availableWidth = Math.max(
            240,
            stage.clientWidth - horizontalPadding,
          );
          const widthScale = availableWidth / baseViewport.width;
          const isLandscape = baseViewport.width > baseViewport.height;
          if (isFullscreen && isLandscape && baseViewport.height > 0) {
            const availableHeight = Math.max(240, stage.clientHeight - 32);
            const heightScale = availableHeight / baseViewport.height;
            effectiveScale = Math.min(3, Math.max(0.35, Math.min(widthScale, heightScale)));
          } else {
            effectiveScale = Math.min(3, Math.max(0.35, widthScale));
          }
        } else if (fitMode === "fit-height" && stage && baseViewport.height > 0) {
          const availableHeight = Math.max(240, stage.clientHeight - 32);
          effectiveScale = Math.min(3, Math.max(0.35, availableHeight / baseViewport.height));
        } else if (isFullscreen && fitMode === "custom") {
          effectiveScale = zoom;
        }

        const viewport = page.getViewport({ scale: effectiveScale });
        // Render at physical HiDPI/Retina resolution (up to 2.5x) so small legal
        // text stays razor-sharp even in fit-to-height or fullscreen modes.
        const outputScale = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform =
          outputScale !== 1
            ? [outputScale, 0, 0, outputScale, 0, 0]
            : undefined;

        const renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform,
        });
        renderTaskCancel = () => renderTask.cancel();
        await renderTask.promise;

        if (!cancelled) {
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(
            "No se pudo cargar el documento PDF. Comprueba que el archivo existe y que tu sesión sigue activa.",
          );
          setLoading(false);
        }
      }
    }

    void renderDocument();

    return () => {
      cancelled = true;
      renderTaskCancel?.();
      void destroyDoc?.();
    };
  }, [materialId, pageNumber, zoom, fitMode, isFullscreen, stageVersion]);

  const controlButtonCls = (active: boolean) =>
    active
      ? "cursor-pointer rounded-md bg-iudex-primary px-2.5 py-1 text-xs font-semibold text-white transition-colors"
      : isFullscreen
        ? "cursor-pointer rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
        : "cursor-pointer rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50";

  return (
    <div
      ref={containerRef}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      className={`select-none print:hidden ${
        isFullscreen
          ? "flex h-dvh w-dvw flex-col bg-slate-950 p-3 sm:p-4"
          : "space-y-3 sm:space-y-4"
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 shadow-sm sm:gap-3 sm:px-4 sm:py-3 ${
          isFullscreen
            ? "mb-3 border-slate-800 bg-slate-900 text-slate-100"
            : "border-slate-200 bg-white text-slate-700"
        }`}
      >
        <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
          <button
            type="button"
            disabled={pageNumber <= 1 || loading}
            onClick={() => setPageNumber((p) => Math.max(p - 1, 1))}
            className={`min-h-10 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 ${
              isFullscreen
                ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            ← Anterior
          </button>
          <span className="px-2 text-xs font-semibold">
            Pág. {numPages > 0 ? pageNumber : 0} / {numPages}
          </span>
          <button
            type="button"
            disabled={numPages === 0 || pageNumber >= numPages || loading}
            onClick={() => setPageNumber((p) => Math.min(p + 1, numPages))}
            className={`min-h-10 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 ${
              isFullscreen
                ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Siguiente →
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setFitMode("fit-width")}
              className={controlButtonCls(fitMode === "fit-width")}
            >
              Ancho
            </button>
            <button
              type="button"
              onClick={() => setFitMode("fit-height")}
              className={controlButtonCls(fitMode === "fit-height")}
            >
              Alto
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto sm:border-l sm:border-slate-300/40 sm:pl-2">
            {ZOOM_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => {
                  setFitMode("custom");
                  setZoom(level);
                }}
                className={controlButtonCls(
                  fitMode === "custom" && zoom === level,
                )}
              >
                {Math.round(level * 100)}%
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="min-h-9 cursor-pointer rounded-lg bg-iudex-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover sm:min-h-0 sm:px-3.5"
          >
            {isFullscreen ? "Salir (Esc)" : "⛶ Pantalla completa"}
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        onTouchStart={(event) => {
          if (event.touches.length === 1) {
            touchStartXRef.current = event.touches[0]?.clientX ?? null;
          }
        }}
        onTouchEnd={(event) => {
          const startX = touchStartXRef.current;
          touchStartXRef.current = null;
          if (startX === null || fitMode === "custom" || loading) return;
          const endX = event.changedTouches[0]?.clientX;
          if (typeof endX !== "number") return;
          const deltaX = endX - startX;
          if (deltaX < -55 && numPages > 0 && pageNumber < numPages) {
            setPageNumber((p) => Math.min(p + 1, numPages));
          } else if (deltaX > 55 && pageNumber > 1) {
            setPageNumber((p) => Math.max(p - 1, 1));
          }
        }}
        className={`relative flex items-start justify-center overflow-auto rounded-2xl border p-2 shadow-inner sm:p-6 ${
          isFullscreen
            ? "flex-1 border-slate-800 bg-slate-900"
            : "min-h-[55dvh] border-slate-200 bg-slate-100 sm:min-h-[680px]"
        }`}
      >
        {error ? (
          <p role="alert" className="max-w-md text-center text-sm text-red-500">
            {error}
          </p>
        ) : (
          <div className="iudex-keep-light relative inline-block bg-white shadow-md">
            <canvas
              ref={canvasRef}
              aria-label={`Visor protegido del documento ${title}`}
              className="block"
            />
            <DynamicWatermarkOverlay email={watermarkEmail} dni={watermarkDni} />
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-xs font-medium text-slate-600">
                Renderizando página protegida...
              </div>
            ) : null}
          </div>
        )}
      </div>

      <p
        className={`hidden text-center text-xs sm:block ${
          isFullscreen ? "mt-2 text-slate-400" : "text-slate-500"
        }`}
      >
        Atajos: <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">←</kbd> /{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">→</kbd>,{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">↓</kbd> o{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">Espacio</kbd> para pasar página ·{" "}
        <kbd className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-slate-800">F</kbd> pantalla completa.
      </p>
    </div>
  );
}
