"use client";

import { useEffect, useState } from "react";

const WATERMARK_POSITIONS = [
  { top: "18%", left: "14%" },
  { top: "48%", left: "36%" },
  { top: "70%", left: "18%" },
  { top: "30%", left: "44%" },
  { top: "62%", left: "42%" },
] as const;

const WATERMARK_INTERVAL_MS = 15_000;

export interface DynamicWatermarkProps {
  email: string;
  dni: string | null;
}

/**
 * Floating semi-transparent watermark shifting smoothly over protected study content
 * (PDFs and videos) with a unified burgundy style to deter unauthorized captures.
 */
export function DynamicWatermarkOverlay({ email, dni }: DynamicWatermarkProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % WATERMARK_POSITIONS.length);
    }, WATERMARK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  const position = WATERMARK_POSITIONS[index] ?? WATERMARK_POSITIONS[0];
  const label = dni ? `${email} · ${dni}` : email;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none"
    >
      <div
        style={{
          top: position.top,
          left: position.left,
          opacity: 0.22,
        }}
        className="absolute -rotate-24 text-base font-semibold tracking-wide text-iudex-primary transition-all duration-1000 ease-in-out sm:text-lg"
      >
        <p>{label}</p>
        <p className="text-xs text-iudex-primary">
          IUDEX Academia · Uso personal intransferible
        </p>
      </div>
    </div>
  );
}
