import Link from "next/link";
import { ResultsAnalyticsClient } from "@/components/profesor/ResultsAnalyticsClient";
import { TeacherFlashcardsAnalyticsClient } from "@/components/profesor/TeacherFlashcardsAnalyticsClient";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardsOverview } from "@/lib/admin/flashcard-results-service";
import { getTeacherResultsOverview } from "@/lib/admin/results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorResultadosPage({
  searchParams,
}: {
  searchParams: Promise<{
    modo?: string;
    tab?: string;
    alumno?: string;
    bloque?: string;
    test?: string;
  }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });

  const sp = await searchParams;
  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const activeMode = sp.modo === "tarjetas" ? "tarjetas" : "tests";
  const db = getDb();

  const [overview, flashcardsOverview] = await Promise.all([
    getTeacherResultsOverview(db, actor),
    getTeacherFlashcardsOverview(db, actor),
  ]);

  const serializedTests = {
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

  const serializedFlashcards = {
    resumenGlobal: flashcardsOverview.resumenGlobal,
    alumnos: flashcardsOverview.alumnos,
    mazos: flashcardsOverview.mazos.map((m) => ({
      ...m,
      ultimaActividadEn: m.ultimaActividadEn
        ? m.ultimaActividadEn.toISOString()
        : null,
    })),
    sesiones: flashcardsOverview.sesiones.map((s) => ({
      ...s,
      inicioEn: s.inicioEn.toISOString(),
      finEn: s.finEn ? s.finEn.toISOString() : null,
    })),
  };

  const initialTab = sp.tab === "graficas" ? "graficas" : "arbol";

  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Seguimiento General del Alumnado
          </p>
          <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
            Resultados de Tests y Tarjetas Dinámicas
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Supervisa el rendimiento de tus alumnos en tests, casos prácticos y
            sesiones de tarjetas dinámicas por rondas, pistas y finalización.
          </p>
        </div>

        <nav
          aria-label="Tipo de seguimiento"
          className="grid w-full grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1 sm:inline-flex sm:w-auto"
        >
          <Link
            href="/profesor/resultados?modo=tests"
            aria-current={activeMode === "tests" ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded-lg px-3 py-2 text-center text-xs font-bold transition sm:min-h-0 sm:px-4 ${
              activeMode === "tests"
                ? "bg-iudex-primary text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tests y Casos ({overview.resumenGlobal.intentosCompletados})
          </Link>
          <Link
            href="/profesor/resultados?modo=tarjetas"
            aria-current={activeMode === "tarjetas" ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded-lg px-3 py-2 text-center text-xs font-bold transition sm:min-h-0 sm:px-4 ${
              activeMode === "tarjetas"
                ? "bg-iudex-primary text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tarjetas ({flashcardsOverview.resumenGlobal.sesionesTotales})
          </Link>
        </nav>
      </header>

      {activeMode === "tarjetas" ? (
        <TeacherFlashcardsAnalyticsClient overview={serializedFlashcards} />
      ) : (
        <ResultsAnalyticsClient
          overview={serializedTests}
          initialTab={initialTab}
          initialAlumnoId={sp.alumno ?? null}
          initialBloqueTitulo={sp.bloque ?? null}
          initialEvaluacionId={sp.test ?? null}
        />
      )}
    </main>
  );
}
