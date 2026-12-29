import Link from "next/link";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  listAuthorizedEvaluations,
  type TipoEvaluacion,
} from "@/lib/evaluation/evaluation-service";
import { CUERPO_OPOSICION_LABELS } from "@/lib/evaluation/scoring";

function evaluationTypeBadge(tipo: TipoEvaluacion): string {
  switch (tipo) {
    case "caso_practico":
      return "Caso Práctico";
    case "test_apartado":
      return "Test de Apartado";
    case "test_tema":
      return "Test de Tema";
    case "test_repaso":
      return "Test de Repaso";
    case "test_general":
      return "Simulacro General";
  }
}

export default async function AulaEvaluacionesPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const evaluaciones = await listAuthorizedEvaluations(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="mx-auto max-w-5xl space-y-8">
      <header className="border-b border-slate-200 pb-5">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Evaluación Activa
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-iudex-primary">
          Tests y Casos Prácticos
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Entrena con el baremo oficial de{" "}
          <strong className="text-slate-900">
            {CUERPO_OPOSICION_LABELS[guard.perfil.cuerpoOposicion]}
          </strong>{" "}
          y supuestos prácticos en pantalla dividida.
        </p>
      </header>

      {evaluaciones.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
          Todavía no hay evaluaciones publicadas en tu calendario docente.
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {evaluaciones.map((ev) => {
            const locked = ev.estadoAcceso !== "disponible";
            const ultimo = ev.ultimoIntento;

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-iudex-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-iudex-primary">
                      {evaluationTypeBadge(ev.tipo)}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {ev.totalPreguntas} preguntas
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-slate-900">
                    {ev.tituloVisible}
                  </h2>

                  {ev.instrucciones ? (
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                      {ev.instrucciones}
                    </p>
                  ) : null}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  {locked ? (
                    <span className="text-xs font-medium text-slate-500">
                      Disponible: {ev.fechaPublicacionMadrid ?? "Próximamente"}
                    </span>
                  ) : (
                    <>
                      <div className="text-xs text-slate-600">
                        {ultimo?.estado === "completada" &&
                        ultimo.notaSobre10 !== null ? (
                          <span>
                            Última puntuación:{" "}
                            <strong className="text-iudex-primary">
                              {ultimo.puntuacionOficial !== null &&
                              ultimo.puntuacionMaxima !== null
                                ? `${ultimo.puntuacionOficial.toFixed(2)} / ${Number.isInteger(ultimo.puntuacionMaxima) ? ultimo.puntuacionMaxima : ultimo.puntuacionMaxima.toFixed(2)} pts`
                                : `${ultimo.notaSobre10.toFixed(2)} / 10`}
                            </strong>
                          </span>
                        ) : ultimo?.estado === "en_curso" ? (
                          <span className="font-medium text-amber-700">
                            Intento en curso
                          </span>
                        ) : (
                          <span>Sin intentos previos</span>
                        )}
                      </div>

                      <Link
                        href={`/aula/evaluaciones/${ev.id}`}
                        className="rounded-lg bg-iudex-primary px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-iudex-primary-hover"
                      >
                        {ultimo?.estado === "en_curso" ? "Continuar" : "Abrir"}
                      </Link>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
