"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { CURRENT_PRIVACY_POLICY_VERSION } from "@/lib/privacy/constants";

/**
 * Unskippable RGPD consent gate rendered before any private Aula content is mounted.
 */
export function RgpdConsentModal({ userName }: { userName: string }) {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAccept() {
    if (!checked || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/privacidad/aceptar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: true }),
      });

      if (!response.ok) {
        setError("No se pudo registrar tu consentimiento. Inténtalo de nuevo.");
        setSubmitting(false);
        return;
      }

      router.refresh();
    } catch {
      setError("Error de conexión al guardar el consentimiento.");
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-900/95 px-4 py-8 sm:px-6 sm:py-12">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="rgpd-modal-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-10"
      >
        <div className="flex items-center gap-3">
          <BrandLogo size="md" />
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Consentimiento Obligatorio RGPD (v{CURRENT_PRIVACY_POLICY_VERSION})
          </p>
        </div>
        <h1
          id="rgpd-modal-title"
          className="mt-2 text-2xl font-bold tracking-tight text-iudex-primary"
        >
          Bienvenido/a, {userName}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Antes de acceder al Aula Virtual de <strong>IUDEX Academia</strong>,
          necesitamos tu consentimiento explícito para el tratamiento de tus datos
          académicos y técnicos con fines estrictamente pedagógicos y de
          protección de la propiedad intelectual:
        </p>

        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>
            Historial de resultados, aciertos y preguntas falladas en simulacros
            tipo test y casos prácticos para seguimiento académico docente.
          </li>
          <li>
            Mensajes internos de tutoría y solicitudes de copias PDF con marca
            de agua nominal.
          </li>
          <li>
            Indicadores técnicos minimizados (hashes con sal de IP y navegador)
            para proteger la autenticación y el uso personal del material.
          </li>
        </ul>

        <p className="mt-4 text-sm text-slate-600">
          Puedes consultar todos los detalles sobre retención, seguridad y
          derechos ARCO en nuestra{" "}
          <Link
            href="/privacidad"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-iudex-primary underline underline-offset-4"
          >
            Política de Privacidad y Protección de Datos
          </Link>
          .
        </p>

        <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-iudex-primary"
          />
          <span className="text-sm text-slate-700">
            He leído la Política de Privacidad y otorgo mi consentimiento
            explícito para el tratamiento de mis métricas de evaluación y
            tutoría académica.
          </span>
        </label>

        {error ? (
          <p role="alert" className="mt-3 text-sm font-medium text-red-700">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            disabled={!checked || submitting}
            onClick={handleAccept}
            className="cursor-pointer rounded-lg bg-iudex-primary px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-iudex-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Guardando..." : "Aceptar y acceder al Aula Virtual"}
          </button>
        </div>
      </section>
    </main>
  );
}
