import { StudentsManagerClient } from "@/components/profesor/StudentsManagerClient";
import { getDb } from "@/db/singleton";
import { listWhitelistAndStudents } from "@/lib/admin/students-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorAlumnosPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const alumnos = await listWhitelistAndStudents(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-6">
      <header>
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Control de Acceso Cerrado
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Alumnos y Lista Blanca (Whitelist)
        </h1>
      </header>

      <StudentsManagerClient initialStudents={alumnos} />
    </main>
  );
}
