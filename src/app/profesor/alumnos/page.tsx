import { StudentsManagerClient } from "@/components/profesor/StudentsManagerClient";
import { getDb } from "@/db/singleton";
import {
  listAllCourseBloques,
  listWhitelistAndStudents,
} from "@/lib/admin/students-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorAlumnosPage() {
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

  const db = getDb();
  const [alumnos, courses] = await Promise.all([
    listWhitelistAndStudents(db, actor),
    listAllCourseBloques(db, actor),
  ]);

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Control de Acceso y Matriculación por Curso
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Alumnos, Lista Blanca y Cursos Permitidos
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Autoriza correos de Gmail y elige exactamente a qué cursos/carpetas
          tiene acceso cada opositor (por ejemplo, ocultar Informática a alumnos
          de Auxilio Judicial).
        </p>
      </header>

      <StudentsManagerClient initialStudents={alumnos} courses={courses} />
    </main>
  );
}
