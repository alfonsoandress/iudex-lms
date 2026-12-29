import { FinderFileExplorer } from "@/components/explorer/FinderFileExplorer";
import { getDb } from "@/db/singleton";
import type { ExplorerBloqueNode } from "@/lib/admin/explorer-service";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function AulaArchivosPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") return null;

  const navBloques = await getAuthorizedNavigationTree(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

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

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Material Docente Autorizado
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Explorador de Archivos
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Navega por bloques, temas y carpetas para abrir tus temarios PDF,
          esquemas y videoclases habilitadas.
        </p>
      </header>

      <FinderFileExplorer initialTree={studentTree} mode="student" />
    </main>
  );
}
