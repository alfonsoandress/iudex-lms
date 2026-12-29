import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { getPublicEnv } from "@/lib/env/public";

export const metadata: Metadata = {
  title:
    "IUDEX Academia | Oposiciones de Justicia — Auxilio Judicial y Tramitación Procesal",
  description:
    "Preparación rigurosa y personalizada para oposiciones a la Administración de Justicia: temarios actualizados, videoclases, tests oficiales, casos prácticos y tutoría directa.",
};

const LANDING_NAV = [
  { href: "#oposiciones", label: "Oposiciones" },
  { href: "#aula-virtual", label: "Aula Virtual" },
  { href: "#metodologia", label: "Metodología" },
  { href: "#contacto", label: "Contacto" },
] as const;

const HIGHLIGHTS = [
  {
    value: "2 Cuerpos",
    label: "Auxilio Judicial (C2) y Tramitación Procesal (C1)",
  },
  {
    value: "37 Temas",
    label: "Temario propio, esquemas y reformas procesales al día",
  },
  {
    value: "Baremo Oficial",
    label: "Corrección adaptada por cuerpo: test, caso práctico e informática",
  },
  {
    value: "100% Privado",
    label: "Plataforma propia sin publicidad ni cesión de datos",
  },
] as const;

const AULA_FEATURES = [
  {
    title: "Explorador de Archivos",
    description:
      "Carpetas organizadas por bloque, tema y apartado con visor PDF protegido y videoclases con control de velocidad.",
    badge: "PDF · Vídeos · Esquemas",
  },
  {
    title: "Tests y Casos Prácticos",
    description:
      "Corrección oficial diferenciada por oposición (Auxilio Judicial y Tramitación Procesal), pantalla dividida para supuestos prácticos e historial de fallos.",
    badge: "Corrección oficial",
  },
  {
    title: "Calendario Docente",
    description:
      "Agenda semanal de estudio, fechas de clases en directo y enlaces de videoconferencia siempre centralizados.",
    badge: "Planificación semanal",
  },
  {
    title: "Tutoría Directa 1-a-1",
    description:
      "Chat privado en tiempo real con el preparador integrado en el propio Aula para resolver dudas al instante.",
    badge: "Tiempo real",
  },
] as const;

const PILLARS = [
  {
    title: "Planificación Guiada",
    description:
      "Calendario docente estructurado semana a semana para avanzar con constancia y consolidar el temario antes de la convocatoria.",
    icon: "calendar",
  },
  {
    title: "Temarios y Videoclases",
    description:
      "Material propio actualizado a cada reforma legal, esquemas claros y explicaciones en vídeo accesibles desde ordenador, tablet o móvil.",
    icon: "folder",
  },
  {
    title: "Entrenamiento de Examen",
    description:
      "Tests por apartado, tema completo, repaso y simulacros generales con revisión detallada de cada intento y cuaderno de fallos.",
    icon: "check",
  },
  {
    title: "Acompañamiento Real",
    description:
      "Grupos cerrados con tutoría directa 1-a-1 y seguimiento académico sobre tus resultados de test para reforzar puntos débiles.",
    icon: "chat",
  },
] as const;

function PillarIcon({ kind }: { kind: (typeof PILLARS)[number]["icon"] }) {
  const cls = "h-5 w-5";
  switch (kind) {
    case "calendar":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <rect x="3" y="4.5" width="18" height="16.5" rx="2.25" />
          <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
        </svg>
      );
    case "folder":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M3 6.75A2.25 2.25 0 0 1 5.25 4.5h4.34a2.25 2.25 0 0 1 1.76.85l1.05 1.3a2.25 2.25 0 0 0 1.76.85h4.59A2.25 2.25 0 0 1 21 9.75v7.5A2.25 2.25 0 0 1 18.75 19.5H5.25A2.25 2.25 0 0 1 3 17.25v-10.5Z" />
        </svg>
      );
    case "check":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <rect x="4" y="3.5" width="16" height="17" rx="2.25" />
          <path d="M8.5 8.5h7M8 13l1.4 1.4L12 11.8M14 13h2.5M8 17l1.4 1.4L12 15.8M14 17h2.5" />
        </svg>
      );
    case "chat":
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cls}
        >
          <path d="M4.5 6.75A2.25 2.25 0 0 1 6.75 4.5h10.5a2.25 2.25 0 0 1 2.25 2.25v7.5a2.25 2.25 0 0 1-2.25 2.25H10l-4.25 3v-3H6.75a2.25 2.25 0 0 1-2.25-2.25v-7.5Z" />
        </svg>
      );
  }
}

export default function LandingPage() {
  const { NEXT_PUBLIC_ACADEMY_EMAIL, NEXT_PUBLIC_TELEGRAM_CONTACT } =
    getPublicEnv();

  return (
    <div className="flex min-h-dvh flex-col bg-iudex-surface text-slate-900">
      {/* Header institucional unificado con MoodleTopShell */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-iudex-sidebar pt-[env(safe-area-inset-top,0px)] text-slate-100 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:py-3">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <BrandLogo size="md" />
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-bold text-white">
                  IUDEX Academia
                </p>
                <p className="truncate text-[11px] text-iudex-accent">
                  Oposiciones de Justicia
                </p>
              </div>
            </Link>

            <nav
              aria-label="Navegación principal"
              className="hidden items-center gap-1 md:flex"
            >
              {LANDING_NAV.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
            <ThemeToggle />

            <a
              href="/api/auth/google/start"
              className="inline-flex min-h-9 items-center justify-center rounded-lg bg-iudex-primary px-3.5 text-xs font-semibold text-white transition-colors hover:bg-iudex-primary-hover sm:h-8 sm:px-4 sm:text-sm"
            >
              Acceder al Aula
            </a>
          </div>
        </div>

        {/* Mobile section quick links */}
        <nav
          aria-label="Secciones de la página"
          className="iudex-nav-strip flex items-center justify-between gap-1.5 overflow-x-auto border-t border-slate-800/80 px-4 py-1.5 sm:justify-start md:hidden"
        >
          {LANDING_NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="flex-1">
        {/* Hero editorial con vista previa del Aula Virtual */}
        <section className="border-b border-slate-200 bg-gradient-to-b from-white via-iudex-surface to-iudex-surface dark:from-[#0f172a] dark:via-[#0b1120] dark:to-[#0b1120]">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
            <div className="space-y-6 lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-iudex-accent/40 bg-iudex-accent/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-iudex-primary uppercase">
                Auxilio Judicial · Tramitación Procesal
              </span>

              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                Tu plaza en la Administración de Justicia, con{" "}
                <span className="text-iudex-primary">método y rigor</span>.
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Aula virtual privada diseñada a medida para opositores de
                Justicia: temarios actualizados, videoclases, simulacros tipo
                test, casos prácticos en pantalla dividida y tutoría directa con
                tu preparador.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href="/api/auth/google/start"
                  className="rounded-xl bg-iudex-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-iudex-primary-hover"
                >
                  Entrar al Aula Virtual (Google)
                </a>
                <a
                  href="#contacto"
                  className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:border-iudex-primary hover:text-iudex-primary"
                >
                  Solicitar información
                </a>
              </div>

              <p className="text-xs text-slate-500">
                Acceso cerrado exclusivo para alumnos matriculados desde
                ordenador, tablet o móvil.
              </p>
            </div>

            {/* Tarjeta institucional estilo Aula Virtual */}
            <div id="aula-virtual" className="scroll-mt-24 lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
                <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-iudex-sidebar px-5 py-4 text-white">
                  <div className="flex items-center gap-3">
                    <BrandLogo size="md" />
                    <div>
                      <p className="text-sm font-bold text-white">
                        Aula Virtual IUDEX
                      </p>
                      <p className="text-[11px] text-iudex-accent">
                        Entorno privado de estudio
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-iudex-primary px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    Acceso privado
                  </span>
                </div>

                <div className="divide-y divide-slate-100 p-2">
                  {AULA_FEATURES.map((feat) => (
                    <div
                      key={feat.title}
                      className="rounded-xl p-3.5 transition hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-slate-900">
                          {feat.title}
                        </h2>
                        <span className="shrink-0 rounded-full bg-iudex-primary/10 px-2 py-0.5 text-[10px] font-semibold text-iudex-primary">
                          {feat.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {feat.description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Banda de indicadores clave */}
        <section className="mx-auto max-w-7xl px-6 py-10">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {HIGHLIGHTS.map((item) => (
              <div
                key={item.value}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <p className="text-xl font-extrabold text-iudex-primary">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Oposiciones */}
        <section
          id="oposiciones"
          className="scroll-mt-24 mx-auto max-w-7xl px-6 py-10"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Cuerpos Generales de Justicia
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                Preparación especializada
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Matrícula modular adaptada al cuerpo que preparas.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
              <div>
                <span className="rounded-full bg-iudex-primary/10 px-3 py-1 text-xs font-semibold text-iudex-primary">
                  Grupo C2 · ESO
                </span>
                <h3 className="mt-4 text-xl font-bold text-slate-900">
                  Auxilio Judicial
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  26 temas completos con enfoque práctico en actos de
                  comunicación, diligencias, embargos y organización judicial.
                  Entrenamiento intensivo en cuestionario test y casos
                  prácticos.
                </p>
                <ul className="mt-5 space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Organización Judicial y Procedimiento Judicial (Temas 1–26)
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Test teórico (100 preguntas): +0,60 por acierto y −0,15 por
                    fallo
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Caso práctico (40 preguntas): +1,00 por acierto y −0,25 por
                    fallo
                  </li>
                </ul>
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
              <div>
                <span className="rounded-full bg-iudex-accent/20 px-3 py-1 text-xs font-semibold text-iudex-primary">
                  Grupo C1 · Bachiller
                </span>
                <h3 className="mt-4 text-xl font-bold text-slate-900">
                  Tramitación Procesal y Administrativa
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  37 temas con dominio profundo de procedimientos civiles,
                  penales, contencioso-administrativos y laborales, resoluciones
                  procesales, ofimática e informática de examen.
                </p>
                <ul className="mt-5 space-y-2 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Test teórico (100 preguntas): +0,60 por acierto y −0,15 por
                    fallo
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Caso práctico (10 preguntas): +2,00 por acierto y −0,50 por
                    fallo
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="font-bold text-iudex-primary">✓</span>
                    Examen de Informática (20 preguntas): +1,00 por acierto y
                    −0,25 por fallo
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </section>

        {/* Metodología */}
        <section
          id="metodologia"
          className="scroll-mt-24 mx-auto max-w-7xl px-6 py-10"
        >
          <div className="border-b border-slate-200 pb-4">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Plataforma Propia
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              Metodología IUDEX
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((pillar) => (
              <article
                key={pillar.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-iudex-primary/10 text-iudex-primary">
                  <PillarIcon kind={pillar.icon} />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {pillar.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Contacto CTA */}
        <section
          id="contacto"
          className="scroll-mt-24 mx-auto max-w-7xl px-6 py-12"
        >
          <div className="rounded-2xl border border-iudex-accent/30 bg-iudex-primary p-8 text-center text-white shadow-md sm:p-12">
            <div className="mx-auto mb-4 flex justify-center">
              <BrandLogo size="lg" />
            </div>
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

      {/* Footer simétrico de 3 columnas idéntico al Aula Virtual */}
      <footer className="mt-8 border-t border-slate-800 bg-iudex-sidebar text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-8 md:flex-row md:items-start md:justify-between">
          <div className="md:max-w-xs">
            <div className="flex h-7 items-center gap-2.5">
              <BrandLogo size="sm" />
              <p className="text-sm font-bold text-white">IUDEX Academia</p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Preparación cerrada y personalizada para Auxilio Judicial y
              Tramitación Procesal.
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-iudex-accent">
              Oposiciones de Justicia
            </p>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Navegación
              </h2>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-10 gap-y-2 text-xs">
              {LANDING_NAV.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="text-slate-300 transition hover:text-white hover:underline"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="/api/auth/google/start"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Acceso al Aula
                </a>
              </li>
            </ul>
          </div>

          <div>
            <div className="flex h-7 items-center">
              <h2 className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
                Contacto y legal
              </h2>
            </div>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <a
                  href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  {NEXT_PUBLIC_ACADEMY_EMAIL}
                </a>
              </li>
              <li>
                <a
                  href={NEXT_PUBLIC_TELEGRAM_CONTACT}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Canal / Contacto Telegram
                </a>
              </li>
              <li>
                <Link
                  href="/privacidad"
                  className="text-slate-300 transition hover:text-white hover:underline"
                >
                  Política de Privacidad y RGPD
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/80 px-6 py-3.5">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <p>
              © {new Date().getFullYear()} IUDEX Academia · Todos los derechos
              reservados.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Desarrollado por{" "}
                <strong className="font-semibold text-slate-200">
                  @alfonsoandress_
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <a
                href="https://www.linkedin.com/in/alfonso-andr%C3%A9s-gim%C3%A9nez-s%C3%A1nchez"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
                </svg>
                LinkedIn
              </a>
              <a
                href="https://github.com/alfonsoandress/iudex-lms"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-300 transition hover:text-white hover:underline"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z" />
                </svg>
                GitHub
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
