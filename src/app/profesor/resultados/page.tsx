import { ResultsAnalyticsClient } from "@/components/profesor/ResultsAnalyticsClient";
import { getDb } from "@/db/singleton";
import { getTeacherResultsOverview } from "@/lib/admin/results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorResultadosPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const overview = await getTeacherResultsOverview(getDb(), actor);

  const serialized = {
    resumenGlobal: overview.resumenGlobal,
    evaluaciones: overview.evaluaciones.map((ev) => ({
      ...ev,
      ultimoIntentoEn: ev.ultimoIntentoEn
        ? ev.ultimoIntentoEn.toISOString()
        : null,
    })),
    preguntasMasFalladasGlobal: overview.preguntasMasFalladasGlobal.map(
      (q) => ({
        ...q,
        alumnosQueFallaron: q.alumnosQueFallaron.map((st) => ({
          ...st,
          ultimoFalloEn: st.ultimoFalloEn.toISOString(),
        })),
      }),
    ),
  };

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Analítica Académica por Evaluación
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Análisis de Resultados de Tests
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consulta cómo rinden los alumnos en cada test, qué preguntas acumulan
          más fallos y exactamente qué alumnos necesitan refuerzo en cada
          cuestión.
        </p>
      </header>

      <ResultsAnalyticsClient overview={serialized} />
    </main>
  );
}
