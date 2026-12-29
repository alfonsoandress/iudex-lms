import Link from "next/link";
import { AnnouncementsBoardClient } from "@/components/announcements/AnnouncementsBoardClient";
import { getDb } from "@/db/singleton";
import { listAnnouncements } from "@/lib/announcements/announcements-service";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function AulaAvisosPage() {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") return null;

  const announcements = await listAnnouncements(getDb(), {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  });

  const serialized = announcements.map((a) => ({
    ...a,
    creadoEn: a.creadoEn.toISOString(),
    actualizadoEn: a.actualizadoEn.toISOString(),
    adjuntos: a.adjuntos.map((f) => ({
      ...f,
      creadoEn: f.creadoEn.toISOString(),
    })),
  }));

  return (
    <main className="space-y-6">
      <nav aria-label="Ruta de navegación" className="text-xs text-slate-500">
        <Link href="/aula" className="hover:text-iudex-primary hover:underline">
          Aula Virtual
        </Link>{" "}
        /{" "}
        <span className="font-semibold text-slate-800">Tablón de Anuncios</span>
      </nav>

      <header className="border-b border-slate-200 pb-4">
        <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
          Historial del Curso
        </p>
        <h1 className="mt-1 text-2xl font-bold text-iudex-primary">
          Avisos y Comunicados del Preparador
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consulta todos los avisos publicados a lo largo del curso junto con
          sus archivos descargables.
        </p>
      </header>

      <AnnouncementsBoardClient
        canManage={false}
        mode="full"
        initialAnnouncements={serialized}
      />
    </main>
  );
}
