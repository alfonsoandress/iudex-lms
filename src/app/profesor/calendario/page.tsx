import { CalendarManagerClient } from "@/components/profesor/CalendarManagerClient";
import { getDb } from "@/db/singleton";
import { listManageableCalendarItems } from "@/lib/admin/calendar-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorCalendarioPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const items = await listManageableCalendarItems(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-6">
      <header>
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Planificación sin Subida de Binarios
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Calendario Docente y Visibilidad
        </h1>
      </header>

      <CalendarManagerClient
        initialItems={items.map((item) => ({
          id: item.id,
          kind: item.kind,
          tipo: item.tipo,
          tituloVisible: item.tituloVisible,
          estadoVisibilidad: item.estadoVisibilidad,
          fechaPublicacionIso: item.fechaPublicacion
            ? item.fechaPublicacion.toISOString()
            : null,
        }))}
      />
    </main>
  );
}
