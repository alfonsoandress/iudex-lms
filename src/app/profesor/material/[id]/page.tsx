import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PdfViewerShell } from "@/components/media/PdfViewerShell";
import { VideoPlayerShell } from "@/components/media/VideoPlayerShell";
import { materiales } from "@/db/schema/curriculum";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";

export default async function ProfesorMaterialPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") return null;

  const { id } = await params;
  const [material] = await getDb()
    .select({
      id: materiales.id,
      tipo: materiales.tipo,
      claveAlmacenamiento: materiales.claveAlmacenamiento,
      tituloVisible: materiales.tituloVisible,
      duracionSegundos: materiales.duracionSegundos,
      estadoVisibilidad: materiales.estadoVisibilidad,
    })
    .from(materiales)
    .where(eq(materiales.id, id))
    .limit(1);

  if (!material) {
    notFound();
  }

  const isPdfMaterial =
    material.tipo === "pdf" || material.tipo === "esquema";
  const isMp4Video = material.claveAlmacenamiento.toLowerCase().endsWith(".mp4");

  return (
    <main className="space-y-6">
      <header className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href="/profesor#archivos"
            className="text-xs font-semibold text-iudex-accent hover:underline"
          >
            ← Volver al Explorador de Archivos
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-iudex-primary">
            {material.tituloVisible}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Vista previa docente · Estado actual:{" "}
            <strong className="capitalize">{material.estadoVisibilidad}</strong>
          </p>
        </div>
      </header>

      {isPdfMaterial ? (
        <PdfViewerShell
          materialId={material.id}
          title={material.tituloVisible}
          watermarkEmail={guard.perfil.email}
          watermarkDni={guard.perfil.dni}
        />
      ) : (
        <VideoPlayerShell
          key={material.id}
          materialId={material.id}
          title={material.tituloVisible}
          initialDurationSeconds={material.duracionSegundos}
          watermarkEmail={guard.perfil.email}
          watermarkDni={guard.perfil.dni}
          sourceMode={isMp4Video ? "mp4" : "hls"}
        />
      )}
    </main>
  );
}
