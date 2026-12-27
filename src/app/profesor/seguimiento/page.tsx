import { StudentsTrackingClient } from "@/components/profesor/StudentsTrackingClient";
import { getDb } from "@/db/singleton";
import { listStudentsTrackingOverview } from "@/lib/admin/tracking-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorSeguimientoPage() {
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

  const overview = await listStudentsTrackingOverview(getDb(), actor);

  const serialized = {
    resumen: overview.resumen,
    alumnos: overview.alumnos.map((st) => ({
      ...st,
      ultimoAccesoEn: st.ultimoAccesoEn
        ? st.ultimoAccesoEn.toISOString()
        : null,
      ultimoTestEn: st.ultimoTestEn ? st.ultimoTestEn.toISOString() : null,
    })),
  };

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Tutorización y Rendimiento Individual
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Seguimiento de Alumnos
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Supervisa la constancia de estudio, alertas de inactividad, evolución
          en tests y preguntas falladas de cada opositor.
        </p>
      </header>

      <StudentsTrackingClient overview={serialized} />
    </main>
  );
}
