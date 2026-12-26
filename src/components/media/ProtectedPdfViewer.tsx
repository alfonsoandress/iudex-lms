"use client";

import { useEffect, useRef, useState } from "react";
import { DynamicWatermarkOverlay } from "./DynamicWatermarkOverlay";

export interface ProtectedPdfViewerProps {
  materialId: string;
  title: string;
  watermarkEmail: string;
  watermarkDni: string | null;
}

const ZOOM_LEVELS = [0.85, 1, 1.25, 1.5] as const;

/**
 * Renders an authorized PDF exclusively onto a virtualized single-page <canvas>
 * with no native download/print controls and a floating nominal watermark.
 */
export function ProtectedPdfViewer({
  materialId,
  title,
  watermarkEmail,
  watermarkDni,
}: ProtectedPdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState<number>(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && (event.key === "p" || event.key === "s")) {
        event.preventDefault();
      }
      if (event.key === "ArrowRight") {
        setPageNumber((prev) => (numPages > 0 ? Math.min(prev + 1, numPages) : prev));
      } else if (event.key === "ArrowLeft") {
        setPageNumber((prev) => Math.max(prev - 1, 1));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [numPages]);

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

        const response = await fetch(`/api/aula/materiales/${materialId}/archivo`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const buffer = await response.arrayBuffer();
        if (cancelled) return;

        const loadingTask = pdfjs.getDocument({ data: buffer });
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

        const viewport = page.getViewport({ scale: zoom });
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderTask = page.render({ canvas, canvasContext: context, viewport });
        renderTaskCancel = () => renderTask.cancel();
        await renderTask.promise;

        if (!cancelled) {
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError(
            "No se pudo cargar el documento PDF. Comprueba que el archivo existe en /data/media y que tu sesión sigue activa.",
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
  }, [materialId, pageNumber, zoom]);

  return (
    <div
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      className="select-none space-y-4 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pageNumber <= 1 || loading}
            onClick={() => setPageNumber((p) => Math.max(p - 1, 1))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            ← Anterior
          </button>
          <span className="px-2 text-xs font-semibold text-slate-700">
            Página {numPages > 0 ? pageNumber : 0} / {numPages}
          </span>
          <button
            type="button"
            disabled={numPages === 0 || pageNumber >= numPages || loading}
            onClick={() => setPageNumber((p) => Math.min(p + 1, numPages))}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Siguiente →
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {ZOOM_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setZoom(level)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                zoom === level
                  ? "bg-iudex-primary text-white"
                  : "border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {Math.round(level * 100)}%
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex min-h-[680px] items-start justify-center overflow-auto rounded-2xl border border-slate-200 bg-slate-100 p-6 shadow-inner">
        {error ? (
          <p role="alert" className="max-w-md text-center text-sm text-red-700">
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
    </div>
  );
}
