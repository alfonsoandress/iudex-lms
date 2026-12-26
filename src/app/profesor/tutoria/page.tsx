import { TeacherTutoringInbox } from "@/components/tutoring/TeacherTutoringInbox";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listTeacherConversations } from "@/lib/tutoring/tutoring-service";

export default async function ProfesorTutoriaPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const conversaciones = await listTeacherConversations(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  const serialized = conversaciones.map((c) => ({
    alumnoId: c.alumnoId,
    nombre: c.nombre,
    email: c.email,
    online: c.online,
    noLeidos: c.noLeidos,
    ultimoMensaje: c.ultimoMensaje
      ? {
          cuerpo: c.ultimoMensaje.cuerpo,
          creadoEn: c.ultimoMensaje.creadoEn.toISOString(),
          emisorId: c.ultimoMensaje.emisorId,
        }
      : null,
  }));

  return (
    <main className="space-y-5">
      <header>
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Comunicación Directa
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Bandeja de Tutoría en Tiempo Real
        </h1>
      </header>

      <TeacherTutoringInbox
        initialConversations={serialized}
        teacherPerfilId={guard.perfil.id}
      />
    </main>
  );
}
