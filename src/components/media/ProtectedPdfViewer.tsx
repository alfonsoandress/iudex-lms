"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DynamicWatermarkOverlay } from "./DynamicWatermarkOverlay";

export interface ProtectedPdfViewerProps {
  materialId: string;
  title: string;
  watermarkEmail: string;
  watermarkDni: string | null;
}

const ZOOM_LEVELS = [0.85, 1, 1.25, 1.5, 1.75] as const;

/**
 * Renders an authorized PDF exclusively onto a virtualized single-page <canvas>
 * with fullscreen mode, instant cached page turns, keyboard shortcuts, and watermark.
 */
export function ProtectedPdfViewer({
  materialId,
  title,
  watermarkEmail,
  watermarkDni,
}: ProtectedPdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfBytesRef = useRef<{ materialId: string; bytes: Uint8Array } | null>(
    null,
  );
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState<number>(1.25);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      setIsFullscreen(
        document.fullscreenElement === containerRef.current &&
          containerRef.current !== null,
      );
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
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

        const effectiveZoom = isFullscreen ? Math.max(zoom, 1.4) : zoom;
        const viewport = page.getViewport({ scale: effectiveZoom });
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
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
  }, [materialId, pageNumber, zoom, isFullscreen]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      className={`select-none print:hidden ${
        isFullscreen
          ? "flex h-screen w-screen flex-col bg-slate-950 p-4"
          : "space-y-4"
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-sm ${
          isFullscreen
            ? "mb-3 border-slate-800 bg-slate-900 text-slate-100"
            : "border-slate-200 bg-white text-slate-700"
        }`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNumber <= 1 || loading}
            onClick={() => setPageNumber((p) => Math.max(p - 1, 1))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
              isFullscreen
                ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            ← Anterior
          </button>
          <span className="px-2 text-xs font-semibold">
            Página {numPages > 0 ? pageNumber : 0} / {numPages}
          </span>
          <button
            type="button"
            disabled={numPages === 0 || pageNumber >= numPages || loading}
            onClick={() => setPageNumber((p) => Math.min(p + 1, numPages))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${
              isFullscreen
                ? "border-slate-700 text-slate-100 hover:bg-slate-800"
                : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            Siguiente →
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {ZOOM_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setZoom(level)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  zoom === level
                    ? "bg-iudex-primary text-white"
                    : isFullscreen
                      ? "border border-slate-700 text-slate-300 hover:bg-slate-800"
                      : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {Math.round(level * 100)}%
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded-lg bg-iudex-primary px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover"
          >
            {isFullscreen ? "Salir pantalla completa (Esc)" : "⛶ Pantalla completa"}
          </button>
        </div>
      </div>

      <div
        className={`relative flex items-start justify-center overflow-auto rounded-2xl border p-6 shadow-inner ${
          isFullscreen
            ? "flex-1 border-slate-800 bg-slate-900"
            : "min-h-[680px] border-slate-200 bg-slate-100"
        }`}
      >
        {error ? (
          <p role="alert" className="max-w-md text-center text-sm text-red-500">
            {error}
          </p>
        ) : (
          <div className="relative inline-block bg-white shadow-md">
            <canvas
              ref={canvasRef}
              aria-label={`Visor protegido del documento ${title}`}
              className="block max-w-full"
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
        className={`text-center text-xs ${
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
