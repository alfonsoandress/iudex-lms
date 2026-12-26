import type { Metadata } from "next";
import Link from "next/link";
import { getPublicEnv } from "@/lib/env/public";

export const metadata: Metadata = {
  title: "IUDEX Academia | Oposiciones de Justicia — Auxilio Judicial y Tramitación Procesal",
  description:
    "Preparación rigurosa y personalizada para oposiciones a la Administración de Justicia: temarios actualizados, videoclases, tests oficiales, casos prácticos y tutoría directa.",
};

const PILLARS = [
  {
    title: "Planificación Guiada",
    description:
      "Calendario docente estructurado semana a semana para avanzar sin agobios y llegar con el temario consolidado a la convocatoria.",
  },
  {
    title: "Temarios y Videoclases",
    description:
      "Material propio actualizado a cada reforma procesal, esquemas visuales y explicaciones en vídeo con controles de velocidad.",
  },
  {
    title: "Tests y Casos Prácticos",
    description:
      "Corrección oficial con penalización (+1 / −0,25), supuestos prácticos en pantalla dividida y Cuaderno automático de preguntas falladas.",
  },
  {
    title: "Tutoría Directa 1-a-1",
    description:
      "Resolución ágil de dudas jurídicas y procesales directamente con tu profesor desde el propio Aula Virtual.",
  },
] as const;

export default function LandingPage() {
  const { NEXT_PUBLIC_ACADEMY_EMAIL, NEXT_PUBLIC_TELEGRAM_CONTACT } =
    getPublicEnv();

  return (
    <div className="min-h-screen bg-iudex-surface text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-iudex-primary text-sm font-black text-iudex-accent">
              IX
            </span>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-iudex-primary">
                IUDEX Academia
              </p>
              <p className="text-[11px] text-slate-500">
                Oposiciones de Justicia
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a href="#oposiciones" className="hover:text-iudex-primary">
              Oposiciones
            </a>
            <a href="#metodologia" className="hover:text-iudex-primary">
              Metodología
            </a>
            <a href="#contacto" className="hover:text-iudex-primary">
              Contacto
            </a>
          </nav>

          <a
            href="/api/auth/google/start"
            className="rounded-xl bg-iudex-primary px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-iudex-primary-hover sm:text-sm"
          >
            Acceder al Aula
          </a>
        </div>
      </header>

      <main>
        <section className="border-b border-slate-200 bg-gradient-to-b from-white to-iudex-surface px-6 py-16 sm:py-24">
          <div className="mx-auto max-w-4xl text-center">
            <span className="inline-block rounded-full border border-iudex-accent/40 bg-iudex-accent/10 px-4 py-1 text-xs font-semibold tracking-wide text-iudex-primary uppercase">
              Auxilio Judicial · Tramitación Procesal
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Tu plaza en la Administración de Justicia, con{" "}
              <span className="text-iudex-primary">método y rigor</span>.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Aula virtual privada diseñada a medida para opositores de
              Justicia: temarios actualizados, simulacros tipo test, casos
              prácticos en pantalla dividida y seguimiento personal real.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <a
                href="/api/auth/google/start"
                className="rounded-xl bg-iudex-primary px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-iudex-primary-hover"
              >
                Entrar al Aula Virtual (Google)
              </a>
              <a
                href="#contacto"
                className="rounded-xl border border-slate-300 bg-white px-7 py-3.5 text-sm font-semibold text-slate-800 transition hover:border-iudex-primary hover:text-iudex-primary"
              >
                Solicitar información
              </a>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Acceso cerrado exclusivo para alumnos matriculados (ordenador de
              escritorio).
            </p>
          </div>
        </section>

        <section id="oposiciones" className="mx-auto max-w-6xl px-6 py-16">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Cuerpos Generales de Justicia
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              Preparación especializada
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <span className="rounded-full bg-iudex-primary/10 px-3 py-1 text-xs font-semibold text-iudex-primary">
                Grupo C2 · ESO
              </span>
              <h3 className="mt-4 text-xl font-bold text-slate-900">
                Auxilio Judicial
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                26 temas completos con enfoque práctico en actos de
                comunicación, diligencias, embargos y organización judicial.
                Entrenamiento intensivo en cuestionario test y casos prácticos.
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <span className="rounded-full bg-iudex-accent/20 px-3 py-1 text-xs font-semibold text-iudex-primary">
                Grupo C1 · Bachiller
              </span>
              <h3 className="mt-4 text-xl font-bold text-slate-900">
                Tramitación Procesal y Administrativa
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                37 temas con dominio profundo de procedimientos civiles,
                penales, contencioso-administrativos y laborales, resoluciones
                procesales y supuestos prácticos de examen.
              </p>
            </article>
          </div>
        </section>

        <section
          id="metodologia"
          className="border-y border-slate-200 bg-white px-6 py-16"
        >
          <div className="mx-auto max-w-6xl">
            <div className="text-center">
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Plataforma Propia
              </p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                Metodología IUDEX
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl border border-slate-200 bg-iudex-surface p-6"
                >
                  <h3 className="text-base font-bold text-iudex-primary">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {pillar.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="contacto" className="mx-auto max-w-4xl px-6 py-16">
          <div className="rounded-3xl bg-iudex-primary p-8 text-center text-white shadow-lg sm:p-12">
            <h2 className="text-2xl font-bold sm:text-3xl">
              ¿Quieres preparar tu próxima convocatoria con nosotros?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-white/85">
              Escríbenos directamente para conocer grupos abiertos, calendario
              de estudio y plazas disponibles.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
              <a
                href={NEXT_PUBLIC_TELEGRAM_CONTACT}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-iudex-accent px-6 py-3 text-sm font-bold text-slate-950 transition hover:brightness-105"
              >
                Escribir por Telegram
              </a>
              <a
                href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
                className="rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                {NEXT_PUBLIC_ACADEMY_EMAIL}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} IUDEX Academia. Todos los derechos reservados.</p>
          <div className="flex items-center gap-6">
            <Link href="/privacidad" className="hover:text-iudex-primary">
              Política de Privacidad y RGPD
            </Link>
            <a href="/api/auth/google/start" className="hover:text-iudex-primary">
              Acceso Alumnos y Profesorado
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
