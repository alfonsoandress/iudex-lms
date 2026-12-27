import { ResultsAnalyticsClient } from "@/components/profesor/ResultsAnalyticsClient";
import { getDb } from "@/db/singleton";
import { getTeacherResultsOverview } from "@/lib/admin/results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorResultadosPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    alumno?: string;
    bloque?: string;
    test?: string;
  }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const sp = await searchParams;
  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const overview = await getTeacherResultsOverview(getDb(), actor);

  const serialized = {
    resumenGlobal: overview.resumenGlobal,
    alumnos: overview.alumnos,
    evaluaciones: overview.evaluaciones.map((ev) => ({
      ...ev,
      ultimoIntentoEn: ev.ultimoIntentoEn
        ? ev.ultimoIntentoEn.toISOString()
        : null,
    })),
    intentosDataset: overview.intentosDataset.map((item) => ({
      ...item,
      fechaEn: item.fechaEn.toISOString(),
    })),
  };

  const initialTab = sp.tab === "graficas" ? "graficas" : "arbol";

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Analítica Académica por Evaluaciones
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Análisis de Resultados de Tests
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Explora los tests en árbol por categoría, tema y repaso, analiza qué
          preguntas fallan más tus alumnos y visualiza su evolución con gráficas
          interactivas.
        </p>
      </header>

      <ResultsAnalyticsClient
        overview={serialized}
        initialTab={initialTab}
        initialAlumnoId={sp.alumno ?? null}
        initialBloqueTitulo={sp.bloque ?? null}
        initialEvaluacionId={sp.test ?? null}
      />
    </main>
  );
}
