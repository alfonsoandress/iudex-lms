import { StudentTutoringFullPage } from "@/components/tutoring/StudentTutoringFullPage";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function AulaTutoriaPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  return (
    <main className="space-y-5">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Comunicación Directa
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Tutoría Privada con el Profesor
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Usa esta vista ampliada para consultas largas. Cuando estés leyendo un
          PDF o viendo un vídeo, sigue disponible el botón rápido de tutoría
          abajo a la derecha.
        </p>
      </header>

      <StudentTutoringFullPage currentPerfilId={guard.perfil.id} />
    </main>
  );
}
