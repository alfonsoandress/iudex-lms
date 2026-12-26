"use client";

import { useEffect, useState } from "react";

const WATERMARK_POSITIONS = [
  { top: "18%", left: "14%" },
  { top: "48%", left: "36%" },
  { top: "70%", left: "18%" },
  { top: "30%", left: "44%" },
  { top: "62%", left: "42%" },
] as const;

export interface DynamicWatermarkProps {
  email: string;
  dni: string | null;
  variant?: "light" | "dark";
}

/**
 * Floating semi-transparent watermark shifting smoothly over protected study content
 * to deter unauthorized captures without modifying server-side media.
 */
export function DynamicWatermarkOverlay({
  email,
  dni,
  variant = "light",
}: DynamicWatermarkProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % WATERMARK_POSITIONS.length);
    }, 4_500);
    return () => window.clearInterval(id);
  }, []);

  const position = WATERMARK_POSITIONS[index] ?? WATERMARK_POSITIONS[0];
  const label = dni ? `${email} · ${dni}` : email;
  const primaryTone =
    variant === "dark" ? "text-white/30 drop-shadow-sm" : "text-slate-900/20";
  const secondaryTone =
    variant === "dark" ? "text-white/25" : "text-iudex-primary/20";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <div
        style={{ top: position.top, left: position.left }}
        className={`absolute -rotate-24 text-sm font-semibold tracking-wide transition-all duration-1000 ease-in-out ${primaryTone}`}
      >
        <p>{label}</p>
        <p className={`text-[11px] ${secondaryTone}`}>
          IUDEX Academia · Uso personal intransferible
        </p>
      </div>
    </div>
  );
}
