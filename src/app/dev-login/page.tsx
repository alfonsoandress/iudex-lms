"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

const DEMO_ACCOUNTS = [
  {
    label: "Entrar como Profesor (Torre de Control)",
    email: "profesor.demo@iudex.local",
    description:
      "Acceso completo a analítica, gestión de alumnos/whitelist, calendario, cola PDF y tutoría en vivo.",
  },
  {
    label: "Entrar como Alumna — Auxilio Judicial",
    email: "ana.demo@iudex.local",
    description:
      "Baremo Auxilio Judicial: test teórico (+0,60 / −0,15) y caso práctico (+1,00 / −0,25).",
  },
  {
    label: "Entrar como Alumno — Tramitación Procesal",
    email: "javier.demo@iudex.local",
    description:
      "Baremo Tramitación Procesal: test teórico (+0,60 / −0,15), caso práctico (+2,00 / −0,50) e informática (+1,00 / −0,25).",
  },
] as const;

export default function DevLoginPage() {
  const router = useRouter();
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loginAs(email: string) {
    setBusyEmail(email);
    setError(null);
    try {
      const res = await fetch("/api/auth/dev-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        setError(
          "No se pudo iniciar sesión local. Ejecuta primero `pnpm run seed:demo`.",
        );
        return;
      }

      const data = (await res.json()) as { redirectTo: string };
      router.replace(data.redirectTo);
    } finally {
      setBusyEmail(null);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-iudex-surface p-4 sm:p-6">
      <section className="w-full max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:space-y-6 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="lg" />
            <div>
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Solo Entorno Local de Desarrollo
              </p>
              <h1 className="mt-0.5 text-xl font-bold text-iudex-primary">
                Acceso Rápido Demo — IUDEX
              </h1>
            </div>
          </div>
          <ThemeToggle />
        </div>
        <p className="text-xs text-slate-600">
          Esta pantalla solo funciona en local (`NODE_ENV=development`) y queda
          desactivada automáticamente (HTTP 404) en producción.
        </p>

        <div className="space-y-3">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              disabled={busyEmail !== null}
              onClick={() => void loginAs(acc.email)}
              className="w-full cursor-pointer rounded-xl border border-slate-200 p-4 text-left transition hover:border-iudex-primary hover:bg-iudex-primary/5 disabled:opacity-50"
            >
              <p className="text-sm font-bold text-iudex-primary">
                {busyEmail === acc.email ? "Iniciando sesión..." : acc.label}
              </p>
              <p className="mt-1 text-xs text-slate-600">{acc.description}</p>
              <p className="mt-1 font-mono text-[11px] text-slate-400">
                {acc.email}
              </p>
            </button>
          ))}
        </div>

        {error ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
