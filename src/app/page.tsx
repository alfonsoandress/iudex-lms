import Link from "next/link";
import { getPublicEnv } from "@/lib/env/public";

export default function HomePage() {
  const { NEXT_PUBLIC_ACADEMY_EMAIL, NEXT_PUBLIC_TELEGRAM_CONTACT } = getPublicEnv();

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-10 shadow-sm">
        <p className="text-sm font-semibold tracking-wider text-iudex-accent uppercase">
          IUDEX Academia
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-iudex-primary sm:text-4xl">
          Oposiciones a la Administración de Justicia
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          Plataforma de estudio cerrada para Auxilio Judicial y Tramitación Procesal.
          Línea base técnica inicializada (Hito 0).
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <a
            href={NEXT_PUBLIC_TELEGRAM_CONTACT}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg bg-iudex-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-iudex-primary-dark"
          >
            Contacto por Telegram
          </a>
          <a
            href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
            className="inline-flex items-center rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            {NEXT_PUBLIC_ACADEMY_EMAIL}
          </a>
        </div>
        <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-500">
          <Link
            href="/privacidad"
            className="underline-offset-4 hover:text-iudex-primary hover:underline"
          >
            Política de Privacidad y Protección de Datos
          </Link>
        </footer>
      </div>
    </main>
  );
}
