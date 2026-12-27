"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export const MIN_DESKTOP_WIDTH_PX = 1024;

export function DesktopOnlyBlockedScreen() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-16">
      <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="md" />
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia — Entorno Privado
            </p>
          </div>
          <ThemeToggle />
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-iudex-primary">
          Acceso exclusivo desde ordenador
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Por motivos de optimización, seguridad y para garantizar un entorno libre
          de distracciones, el acceso al Aula Virtual está restringido
          exclusivamente a ordenadores de escritorio o portátiles (resolución
          mínima {MIN_DESKTOP_WIDTH_PX}px).
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Planifica tus sesiones de estudio desde tu equipo principal para leer
          temarios, ver vídeos explicativos y realizar simulacros cómodamente.
        </p>
        <div className="mt-8 border-t border-slate-200 pt-5">
          <Link
            href="/"
            className="text-sm font-medium text-iudex-primary underline-offset-4 hover:underline"
          >
            ← Volver a la página principal
          </Link>
        </div>
      </section>
    </main>
  );
}

/**
 * Secondary client-side Desktop-Only barrier checking viewport width (>= 1024px)
 * and coarse-only touch pointers.
 */
export function DesktopOnlyClientGuard({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const evaluate = () => {
      const tooNarrow = window.innerWidth < MIN_DESKTOP_WIDTH_PX;
      const coarseOnly =
        window.matchMedia("(pointer: coarse)").matches &&
        window.matchMedia("(hover: none)").matches;
      setBlocked(tooNarrow || coarseOnly);
    };

    evaluate();
    window.addEventListener("resize", evaluate);
    return () => window.removeEventListener("resize", evaluate);
  }, []);

  if (blocked) {
    return <DesktopOnlyBlockedScreen />;
  }

  return <>{children}</>;
}
