import { CalendarBoardClient } from "@/components/calendar/CalendarBoardClient";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listCalendarEvents } from "@/lib/calendar/events-service";

export default async function ProfesorCalendarioPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const events = await listCalendarEvents(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Planificación Académica
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Calendario y Eventos Docente
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Programa qué deben estudiar los alumnos cada día, indica el curso,
          horario y añade enlaces de videoconferencia o recursos.
        </p>
      </header>

      <CalendarBoardClient
        canEdit={true}
        initialEvents={events.map((e) => ({
          id: e.id,
          titulo: e.titulo,
          descripcion: e.descripcion,
          curso: e.curso,
          fechaInicioIso: e.fechaInicio.toISOString(),
          fechaFinIso: e.fechaFin ? e.fechaFin.toISOString() : null,
          enlace: e.enlace,
          creadoPorNombre: e.creadoPorNombre,
        }))}
      />
    </main>
  );
}
