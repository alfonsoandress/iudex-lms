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
      <header>
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Estampado Forense con pdf-lib (Concurrencia = 1)
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Cola de Copias PDF Personalizadas
        </h1>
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
