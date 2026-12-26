import { FinderFileExplorer } from "@/components/explorer/FinderFileExplorer";
import { getDb } from "@/db/singleton";
import { getTeacherFileExplorerTree } from "@/lib/admin/explorer-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorExploradorPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const tree = await getTeacherFileExplorerTree(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Estructura de Contenidos
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Explorador de Archivos (Control de Visibilidad)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Todos los temarios, esquemas y vídeos subidos aparecen desplegados.
          Pulsa «Mostrar» u «Ocultar» para dar o quitar acceso a los alumnos.
        </p>
      </header>

      <FinderFileExplorer initialTree={tree} mode="teacher" />
    </main>
  );
}
