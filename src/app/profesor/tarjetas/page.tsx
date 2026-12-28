import { TeacherFlashcardsAnalyticsClient } from "@/components/profesor/TeacherFlashcardsAnalyticsClient";
import { getDb } from "@/db/singleton";
import { getTeacherFlashcardsOverview } from "@/lib/admin/flashcard-results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorTarjetasPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const overview = await getTeacherFlashcardsOverview(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  const serialized = {
    resumenGlobal: overview.resumenGlobal,
    alumnos: overview.alumnos,
    mazos: overview.mazos.map((m) => ({
      ...m,
      ultimaActividadEn: m.ultimaActividadEn
        ? m.ultimaActividadEn.toISOString()
        : null,
    })),
    sesiones: overview.sesiones.map((s) => ({
      ...s,
      inicioEn: s.inicioEn.toISOString(),
      finEn: s.finEn ? s.finEn.toISOString() : null,
    })),
  };

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Seguimiento Docente · Active Recall
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Tarjetas dinámicas — Rendimiento del Alumnado
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Supervisa sesiones, rondas sucesivas de repaso, uso de pistas por
          pregunta y si el alumnado completó sus fallos al 100 % o abandonó con
          preguntas pendientes.
        </p>
      </header>

      <TeacherFlashcardsAnalyticsClient overview={serialized} />
    </main>
  );
}
