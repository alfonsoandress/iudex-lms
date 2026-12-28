import Link from "next/link";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { formatMadridDateTime } from "@/lib/calendar/madrid";
import { listStudentFailedQuestions } from "@/lib/evaluation/failed-questions-service";

export default async function AulaFallosPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const fallos = await listStudentFailedQuestions(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="mx-auto max-w-5xl space-y-8">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Repaso Inteligente
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-iudex-primary">
          Cuaderno de Preguntas Falladas
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Revisa tus errores históricos ordenados por frecuencia para reforzar
          artículos y plazos clave antes del examen oficial.
        </p>
      </header>

      {fallos.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
          Aún no tienes preguntas falladas registradas en simulacros
          completados. ¡Sigue practicando en{" "}
          <Link
            href="/aula/evaluaciones"
            className="font-semibold text-iudex-primary underline underline-offset-4"
          >
            Tests y Casos Prácticos
          </Link>
          !
        </section>
      ) : (
        <section className="space-y-4">
          {fallos.map((item) => (
            <article
              key={item.preguntaId}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-iudex-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-iudex-primary">
                    Pregunta #{item.numeroPregunta}
                  </span>
                  <Link
                    href={`/aula/evaluaciones/${item.evaluacionId}`}
                    className="text-xs font-semibold text-iudex-accent hover:underline"
                  >
                    {item.evaluacionTitulo}
                  </Link>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                    Fallada {item.vecesFallada}{" "}
                    {item.vecesFallada === 1 ? "vez" : "veces"}
                  </span>
                  <span className="text-slate-400">
                    Último fallo: {formatMadridDateTime(item.ultimoFalloEn)}
                  </span>
                </div>
              </div>

              <h2 className="mt-3 text-sm font-semibold leading-relaxed text-slate-900">
                <span className="mr-1.5 text-iudex-primary">
                  {item.numeroPregunta}.
                </span>
                {item.enunciado}
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {item.ultimaOpcionMarcada ? (
                  <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-900">
                    <p className="font-semibold text-red-700">
                      Tu última respuesta marcada:
                    </p>
                    <p className="mt-1">{item.ultimaOpcionMarcada}</p>
                  </div>
                ) : null}
                {item.opcionCorrecta ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                    <p className="font-semibold text-emerald-700">
                      Respuesta correcta:
                    </p>
                    <p className="mt-1">{item.opcionCorrecta}</p>
                  </div>
                ) : null}
              </div>

              {item.referenciaLegal || item.explicacion ? (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                  {item.referenciaLegal ? (
                    <p className="font-semibold text-iudex-primary">
                      Referencia normativa: {item.referenciaLegal}
                    </p>
                  ) : null}
                  {item.explicacion ? (
                    <p className="mt-1 leading-relaxed">{item.explicacion}</p>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
