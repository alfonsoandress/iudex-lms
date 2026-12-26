"use client";

import dynamic from "next/dynamic";
import type { ProtectedPdfViewerProps } from "./ProtectedPdfViewer";

const LazyProtectedPdfViewer = dynamic(
  () => import("./ProtectedPdfViewer").then((mod) => mod.ProtectedPdfViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[540px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500 shadow-sm">
        Cargando visor PDF protegido...
      </div>
    ),
  },
);

/**
 * Lazy-loaded wrapper ensuring pdfjs-dist is only downloaded when opening a PDF.
 */
export function PdfViewerShell(props: ProtectedPdfViewerProps) {
  return <LazyProtectedPdfViewer {...props} />;
}
