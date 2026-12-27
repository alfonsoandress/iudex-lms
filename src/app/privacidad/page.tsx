import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { getPublicEnv } from "@/lib/env/public";
import { CURRENT_PRIVACY_POLICY_VERSION } from "@/lib/privacy/constants";

export const metadata: Metadata = {
  title: "Política de Privacidad y Protección de Datos",
  description:
    "Información transparente sobre el tratamiento de datos académicos, métricas de estudio y medidas de seguridad en IUDEX Academia.",
};

export default function PrivacidadPage() {
  const { NEXT_PUBLIC_ACADEMY_EMAIL } = getPublicEnv();

  return (
    <main className="mx-auto max-w-3xl px-6 py-14">
      <article className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              IUDEX Academia — Versión {CURRENT_PRIVACY_POLICY_VERSION}
            </p>
          </div>
          <ThemeToggle />
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-iudex-primary">
          Política de Privacidad y Protección de Datos
        </h1>

        <section className="mt-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              1. Responsable del tratamiento
            </h2>
            <p className="mt-2">
              <strong>IUDEX Academia</strong> es responsable del tratamiento de
              los datos personales de los opositores matriculados en su Aula
              Virtual. Contacto oficial:{" "}
              <a
                href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
                className="font-medium text-iudex-primary underline underline-offset-4"
              >
                {NEXT_PUBLIC_ACADEMY_EMAIL}
              </a>
              .
            </p>
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              2. Qué datos registramos y con qué finalidad
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong>Identificación académica:</strong> nombre, correo
                electrónico autorizado en lista blanca y DNI (utilizado
                exclusivamente para marcas de agua nominales en el visor y copias
                PDF autorizadas).
              </li>
              <li>
                <strong>Rendimiento académico en evaluaciones:</strong> historial
                de intentos, aciertos, fallos y respuestas en simulacros tipo
                test y casos prácticos, así como mensajes internos de tutoría
                con el profesor.
              </li>
              <li>
                <strong>Seguridad de acceso minimizada:</strong> dirección IP y{" "}
                <em>User-Agent</em> almacenados únicamente como{" "}
                <strong>hashes criptográficos con sal secreta</strong> (nunca en
                claro en logs) para proteger el acceso autenticado al Aula.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              3. Almacenamiento soberano y retención
            </h2>
            <p className="mt-2">
              Todos los datos y materiales se alojan en infraestructura privada
              propia (<strong>PostgreSQL 16 self-hosted</strong> con copias de
              seguridad cifradas), sin cesión de datos a terceros ni rastreadores
              publicitarios. Los datos se conservan durante la vigencia de la
              matrícula y se suprimen o anonimizan al finalizar la relación
              formativa o ante solicitud del interesado.
            </p>
          </div>

          <div>
            <h2 className="text-base font-bold text-slate-900">
              4. Derechos de los alumnos (RGPD)
            </h2>
            <p className="mt-2">
              Puedes ejercer tus derechos de acceso, rectificación, supresión,
              limitación y portabilidad escribiendo en cualquier momento a{" "}
              <a
                href={`mailto:${NEXT_PUBLIC_ACADEMY_EMAIL}`}
                className="font-medium text-iudex-primary underline underline-offset-4"
              >
                {NEXT_PUBLIC_ACADEMY_EMAIL}
              </a>
              .
            </p>
          </div>
        </section>

        <div className="mt-10 border-t border-slate-200 pt-6">
          <Link
            href="/"
            className="text-sm font-medium text-iudex-primary underline-offset-4 hover:underline"
          >
            ← Volver a la página principal
          </Link>
        </div>
      </article>
    </main>
  );
}
