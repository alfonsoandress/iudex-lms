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
  const isDark = variant === "dark";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none"
    >
      <div
        style={{
          top: position.top,
          left: position.left,
          opacity: isDark ? 0.34 : 0.18,
          textShadow: isDark
            ? "0 1px 4px rgba(15, 23, 42, 0.9), 0 0 2px rgba(15, 23, 42, 0.85)"
            : undefined,
        }}
        className={`absolute -rotate-24 text-base font-semibold tracking-wide transition-all duration-1000 ease-in-out sm:text-lg ${
          isDark ? "text-white" : "text-slate-900"
        }`}
      >
        <p>{label}</p>
        <p
          className={`text-xs ${
            isDark ? "text-slate-100" : "text-iudex-primary"
          }`}
        >
          IUDEX Academia · Uso personal intransferible
        </p>
      </div>
    </div>
  );
}
