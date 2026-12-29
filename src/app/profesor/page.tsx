import Link from "next/link";
import { AnnouncementsBoardClient } from "@/components/announcements/AnnouncementsBoardClient";
import { CalendarBoardClient } from "@/components/calendar/CalendarBoardClient";
import { FinderFileExplorer } from "@/components/explorer/FinderFileExplorer";
import { getDb } from "@/db/singleton";
import { getTeacherAnalyticsOverview } from "@/lib/admin/analytics-service";
import { getTeacherFileExplorerTree } from "@/lib/admin/explorer-service";
import { listAnnouncements } from "@/lib/announcements/announcements-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listCalendarEvents } from "@/lib/calendar/events-service";

export default async function ProfesorHomePage({
  searchParams,
}: {
  searchParams: Promise<{ bloque?: string; tema?: string; subtema?: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });

  const sp = await searchParams;

  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const db = getDb();
  const [stats, tree, events, announcements] = await Promise.all([
    getTeacherAnalyticsOverview(db, actor),
    getTeacherFileExplorerTree(db, actor),
    listCalendarEvents(db, actor),
    listAnnouncements(db, actor),
  ]);

  const serializedAnnouncements = announcements.map((a) => ({
    ...a,
    creadoEn: a.creadoEn.toISOString(),
    actualizadoEn: a.actualizadoEn.toISOString(),
    adjuntos: a.adjuntos.map((f) => ({
      ...f,
      creadoEn: f.creadoEn.toISOString(),
    })),
  }));

  return (
    <main className="space-y-7 sm:space-y-10">
      <section
        id="inicio"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Torre de Control Docente
            </p>
            <h1 className="mt-1 text-xl font-bold text-iudex-primary sm:text-3xl">
              Bienvenido, {guard.perfil.nombre}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Controla qué carpetas y documentos ven los alumnos y programa las
              clases en el calendario.
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-2.5 sm:w-auto sm:grid-cols-4 sm:gap-3">
            <Link
              href="/profesor/alumnos"
              className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center transition hover:bg-slate-100 sm:px-4"
            >
              <p className="text-[11px] font-medium text-slate-500">Alumnos</p>
              <p className="text-lg font-bold text-slate-900">
                {stats.alumnosActivos}
              </p>
              <p className="text-[10px] text-slate-400">Matriculados</p>
            </Link>
            <Link
              href="/profesor/resultados"
              className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center transition hover:bg-slate-100 sm:px-4"
            >
              <p className="text-[11px] font-medium text-slate-500">
                Resultados
              </p>
              <p className="text-lg font-bold text-iudex-primary">
                {stats.intentosCompletados > 0
                  ? `${stats.notaMediaSobre10.toFixed(1)}/10`
                  : "—"}
              </p>
              <p className="text-[10px] text-slate-400">
                {stats.intentosCompletados} tests
              </p>
            </Link>
            <Link
              href="/profesor/solicitudes-pdf"
              className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center transition hover:bg-slate-100 sm:px-4"
            >
              <p className="text-[11px] font-medium text-slate-500">
                Copias PDF
              </p>
              <p className="text-lg font-bold text-iudex-accent">
                {stats.solicitudesPdfPendientes}
              </p>
              <p className="text-[10px] text-slate-400">Pendientes</p>
            </Link>
            <Link
              href="/profesor/tutoria"
              className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center transition hover:bg-slate-100 sm:px-4"
            >
              <p className="text-[11px] font-medium text-slate-500">Tutoría</p>
              <p className="text-lg font-bold text-iudex-primary">
                {stats.mensajesNoLeidos}
              </p>
              <p className="text-[10px] text-slate-400">Sin leer</p>
            </Link>
          </div>
        </div>
      </section>

      <section id="avisos" className="scroll-mt-28 lg:scroll-mt-24">
        <AnnouncementsBoardClient
          canManage={true}
          mode="embedded"
          fullHistoryHref="/profesor/avisos"
          initialAnnouncements={serializedAnnouncements}
        />
      </section>

      <section id="archivos" className="scroll-mt-28 space-y-3 lg:scroll-mt-24">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Explorador de Archivos (Mostrar / Ocultar a Alumnos)
          </h2>
          <p className="text-xs text-slate-500">
            Entra en cualquier carpeta para habilitar o deshabilitar documentos
            PDF, vídeos y formularios de test de forma instantánea.
          </p>
        </div>
        <FinderFileExplorer
          initialTree={tree}
          mode="teacher"
          initialBloqueId={sp.bloque ?? null}
          initialTemaId={sp.tema ?? null}
          initialSubtemaId={sp.subtema ?? null}
        />
      </section>

      <section id="calendario" className="scroll-mt-28 space-y-3 lg:scroll-mt-24">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Calendario Docente y Videoconferencias
          </h2>
          <p className="text-xs text-slate-500">
            Solo el profesorado puede añadir o borrar eventos; todos los alumnos
            verán la agenda actualizada en su Aula.
          </p>
        </div>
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
      </section>
    </main>
  );
}
