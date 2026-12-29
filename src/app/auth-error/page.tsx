import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { getPublicEnv } from "@/lib/env/public";

export const metadata: Metadata = {
  title: "Acceso no autorizado",
  robots: { index: false, follow: false },
};

export default function AuthErrorPage() {
  const { NEXT_PUBLIC_ACADEMY_EMAIL, NEXT_PUBLIC_TELEGRAM_CONTACT } = getPublicEnv();

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10 sm:px-6 sm:py-16">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-10">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo size="md" />
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia — Aula Virtual Privada
            </p>
          </div>
          <ThemeToggle />
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-iudex-primary">
          No hemos podido autorizar tu acceso
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          El Aula Virtual de IUDEX Academia es un entorno privado exclusivo para
          alumnos matriculados. Tu cuenta de Google no dispone de acceso activo en
          este momento.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Si ya eres alumno o deseas formalizar tu matrícula, ponte en contacto con
          la dirección académica a través de nuestros canales oficiales:
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
            className="inline-flex items-center justify-center rounded-lg bg-iudex-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-iudex-primary-dark"
          >
            Escribir a {NEXT_PUBLIC_ACADEMY_EMAIL}
          </a>
          <a
            href={NEXT_PUBLIC_TELEGRAM_CONTACT}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Contactar por Telegram
          </a>
        </div>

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
