import Link from "next/link";
import { AnnouncementsBoardClient } from "@/components/announcements/AnnouncementsBoardClient";
import { CalendarBoardClient } from "@/components/calendar/CalendarBoardClient";
import { FinderFileExplorer } from "@/components/explorer/FinderFileExplorer";
import { getDb } from "@/db/singleton";
import type { ExplorerBloqueNode } from "@/lib/admin/explorer-service";
import { listAnnouncements } from "@/lib/announcements/announcements-service";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listCalendarEvents } from "@/lib/calendar/events-service";

export default async function AulaHomePage({
  searchParams,
}: {
  searchParams: Promise<{ bloque?: string; tema?: string; subtema?: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });

  const sp = await searchParams;

  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const db = getDb();
  const [navBloques, events, announcements] = await Promise.all([
    getAuthorizedNavigationTree(db, actor),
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

  const studentTree: ExplorerBloqueNode[] = navBloques.map((b) => ({
    id: b.id,
    tituloVisible: b.tituloVisible,
    temas: b.temas.map((t) => ({
      id: t.id,
      numeroTema: t.numeroTema,
      tituloVisible: t.tituloVisible,
      subtemas: t.subtemas.map((s) => ({
        id: s.id,
        tituloVisible: s.tituloVisible,
        archivos: [
          ...s.materiales
            .filter((m) => m.estadoAcceso === "disponible")
            .map((m) => ({
              id: m.id,
              tipo: m.tipo,
              tituloVisible: m.tituloVisible,
              nombreDescarga: m.tituloVisible,
              visible: true,
              estadoVisibilidad: "publicado" as const,
            })),
          ...s.evaluaciones
            .filter((ev) => ev.estadoAcceso === "disponible")
            .map((ev) => ({
              id: ev.id,
              tipo: "formulario" as const,
              tituloVisible: ev.tituloVisible,
              nombreDescarga: ev.tituloVisible,
              visible: true,
              estadoVisibilidad: "publicado" as const,
              totalPreguntas: ev.totalPreguntas,
              esCasoPractico: ev.esCasoPractico,
            })),
          ...s.mazosTarjetas
            .filter((m) => m.estadoAcceso === "disponible")
            .flatMap((m) => [
              ...m.apartados.map((ap) => {
                const titulo = `Tarjetas - Apartado ${ap.numero}. ${ap.titulo}`;
                return {
                  id: `${m.id}:ap:${ap.numero}`,
                  mazoId: m.id,
                  apartadoNumero: ap.numero,
                  tipo: "tarjetas" as const,
                  tituloVisible: titulo,
                  nombreDescarga: titulo,
                  visible: true,
                  estadoVisibilidad: "publicado" as const,
                  totalPreguntas: ap.totalTarjetas,
                };
              }),
              {
                id: `${m.id}:full`,
                mazoId: m.id,
                apartadoNumero: null,
                tipo: "tarjetas" as const,
                tituloVisible: "Tarjetas - Tema Completo",
                nombreDescarga: `${m.tituloVisible} - Tema Completo`,
                visible: true,
                estadoVisibilidad: "publicado" as const,
                totalPreguntas: m.totalTarjetas,
              },
            ]),
        ],
      })),
    })),
  }));

  const totalVisibleFiles = studentTree.reduce(
    (sum, b) =>
      sum +
      b.temas.reduce(
        (tSum, t) =>
          tSum + t.subtemas.reduce((sSum, s) => sSum + s.archivos.length, 0),
        0,
      ),
    0,
  );

  return (
    <main className="space-y-7 sm:space-y-10">
      <section
        id="inicio"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="lg:max-w-xl">
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Aula Virtual · Administración de Justicia
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-iudex-primary sm:text-3xl">
              Bienvenido/a, {guard.perfil.nombre}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Accede a tus carpetas de estudio, temarios PDF, videoclases,
              formularios interactivos de test y al calendario semanal.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:shrink-0">
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center sm:px-4">
              <p className="text-[11px] font-medium text-slate-500">
                Archivos visibles
              </p>
              <p className="text-xl font-bold text-iudex-primary">
                {totalVisibleFiles}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-center sm:px-4">
              <p className="text-[11px] font-medium text-slate-500">
                Eventos calendario
              </p>
              <p className="text-xl font-bold text-slate-900">{events.length}</p>
            </div>
            <Link
              href="/aula/tarjetas"
              className="flex min-h-12 flex-col justify-center rounded-xl border border-iudex-primary bg-iudex-primary px-3.5 py-2.5 text-center text-white shadow-xs transition hover:bg-iudex-primary-hover sm:px-4"
            >
              <p className="text-[11px] font-semibold text-white/90">
                Tarjetas dinámicas
              </p>
              <p className="mt-0.5 text-xs font-semibold text-white">
                Estudiar ahora →
              </p>
            </Link>
            <Link
              href="/aula/fallos"
              className="flex min-h-12 flex-col justify-center rounded-xl border border-iudex-primary/20 bg-iudex-primary/5 px-3.5 py-2.5 text-center transition hover:bg-iudex-primary/10 sm:px-4"
            >
              <p className="text-[11px] font-semibold text-iudex-primary">
                Cuaderno de fallos
              </p>
              <p className="mt-0.5 text-xs font-medium text-slate-600">
                Repasar errores →
              </p>
            </Link>
          </div>
        </div>
      </section>

      <section id="avisos" className="scroll-mt-28 lg:scroll-mt-24">
        <AnnouncementsBoardClient
          canManage={false}
          mode="embedded"
          fullHistoryHref="/aula/avisos"
          initialAnnouncements={serializedAnnouncements}
        />
      </section>

      <section id="archivos" className="scroll-mt-28 space-y-3 lg:scroll-mt-24">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Explorador de Archivos
          </h2>
          <p className="text-xs text-slate-500">
            Haz clic en cada carpeta para abrir los temarios, tests y vídeos
            habilitados.
          </p>
        </div>
        <FinderFileExplorer
          initialTree={studentTree}
          mode="student"
          initialBloqueId={sp.bloque ?? null}
          initialTemaId={sp.tema ?? null}
          initialSubtemaId={sp.subtema ?? null}
        />
      </section>

      <section id="calendario" className="scroll-mt-28 space-y-3 lg:scroll-mt-24">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Calendario de Estudio
          </h2>
          <p className="text-xs text-slate-500">
            Planificación semanal, clases en directo y enlaces publicados por el
            profesor.
          </p>
        </div>
        <CalendarBoardClient
          canEdit={false}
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
