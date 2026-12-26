"use client";

import dynamic from "next/dynamic";
import type { ProtectedHlsPlayerProps } from "./ProtectedHlsPlayer";

const LazyProtectedHlsPlayer = dynamic(
  () => import("./ProtectedHlsPlayer").then((mod) => mod.ProtectedHlsPlayer),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-video w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 text-sm text-slate-300 shadow-sm">
        Cargando reproductor de vídeo HLS protegido...
      </div>
    ),
  },
);

/**
 * Lazy-loaded wrapper ensuring hls.js is only downloaded when opening a video lesson.
 */
export function VideoPlayerShell(props: ProtectedHlsPlayerProps) {
  return <LazyProtectedHlsPlayer {...props} />;
}
