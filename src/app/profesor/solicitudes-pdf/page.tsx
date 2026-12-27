import { PdfQueueClient } from "@/components/profesor/PdfQueueClient";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listTeacherPdfRequests } from "@/lib/pdf/watermark-engine";

export default async function ProfesorSolicitudesPdfPage() {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const solicitudes = await listTeacherPdfRequests(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  return (
    <main className="space-y-6">
      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Gestión de Descargas Protegidas
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Cola de Copias PDF Personalizadas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Aprueba o rechaza las solicitudes de los alumnos para generar copias
          en PDF marcadas con sus datos personales.
        </p>
      </header>

      <PdfQueueClient
        initialRequests={solicitudes.map((s) => ({
          id: s.id,
          estado: s.estado,
          solicitadoEnIso: s.solicitadoEn.toISOString(),
          alumnoNombre: s.alumnoNombre,
          alumnoEmail: s.alumnoEmail,
          alumnoDni: s.alumnoDni,
          materialTitulo: s.materialTitulo,
          nombreDescarga: s.nombreDescarga,
        }))}
      />
    </main>
  );
}
