import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PdfViewerShell } from "@/components/media/PdfViewerShell";
import { VideoPlayerShell } from "@/components/media/VideoPlayerShell";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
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
  const [row] = await getDb()
    .select({
      id: materiales.id,
      tipo: materiales.tipo,
      claveAlmacenamiento: materiales.claveAlmacenamiento,
      tituloVisible: materiales.tituloVisible,
      duracionSegundos: materiales.duracionSegundos,
      estadoVisibilidad: materiales.estadoVisibilidad,
      subtemaId: subtemas.id,
      subtemaTitulo: subtemas.tituloVisible,
      temaId: temas.id,
      temaTitulo: temas.tituloVisible,
      bloqueId: bloques.id,
      bloqueTitulo: bloques.tituloVisible,
    })
    .from(materiales)
    .innerJoin(subtemas, eq(subtemas.id, materiales.subtemaId))
    .innerJoin(temas, eq(temas.id, subtemas.temaId))
    .innerJoin(bloques, eq(bloques.id, temas.bloqueId))
    .where(eq(materiales.id, id))
    .limit(1);

  if (!row) {
    notFound();
  }

  const isSyntheticWrapper =
    row.subtemaTitulo.trim().toLowerCase() === "documentos" ||
    row.subtemaTitulo.trim().toLowerCase() === "archivos";

  const bloqueHref = `/profesor?bloque=${encodeURIComponent(row.bloqueId)}#archivos`;
  const temaHref = `/profesor?bloque=${encodeURIComponent(row.bloqueId)}&tema=${encodeURIComponent(row.temaId)}#archivos`;
  const parentFolderHref = isSyntheticWrapper
    ? temaHref
    : `/profesor?bloque=${encodeURIComponent(row.bloqueId)}&tema=${encodeURIComponent(row.temaId)}&subtema=${encodeURIComponent(row.subtemaId)}#archivos`;
  const parentFolderName = isSyntheticWrapper
    ? row.temaTitulo
    : row.subtemaTitulo;

  const isPdfMaterial =
    row.tipo === "pdf" ||
    row.tipo === "esquema" ||
    row.tipo === "presentacion" ||
    row.tipo === "preguntas_respuestas";
  const isMp4Video = row.claveAlmacenamiento.toLowerCase().endsWith(".mp4");

  return (
    <main className="space-y-6">
      <header className="space-y-3 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
          <Link
            href={parentFolderHref}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            ← Volver a {parentFolderName}
          </Link>

          <nav aria-label="Ruta del archivo" className="flex flex-wrap items-center gap-1">
            <Link
              href="/profesor#archivos"
              className="hover:text-iudex-primary hover:underline"
            >
              Inicio
            </Link>
            <span>/</span>
            <Link href={bloqueHref} className="hover:text-iudex-primary hover:underline">
              {row.bloqueTitulo}
            </Link>
            <span>/</span>
            <Link href={temaHref} className="hover:text-iudex-primary hover:underline">
              {row.temaTitulo}
            </Link>
            {!isSyntheticWrapper ? (
              <>
                <span>/</span>
                <Link
                  href={parentFolderHref}
                  className="hover:text-iudex-primary hover:underline"
                >
                  {row.subtemaTitulo}
                </Link>
              </>
            ) : null}
            <span>/</span>
            <span className="font-semibold text-iudex-primary">
              {row.tituloVisible}
            </span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-iudex-primary">
            {row.tituloVisible}
          </h1>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
            Estado: {row.estadoVisibilidad}
          </span>
        </div>
      </header>

      {isPdfMaterial ? (
        <PdfViewerShell
          materialId={row.id}
          title={row.tituloVisible}
          watermarkEmail={guard.perfil.email}
          watermarkDni={guard.perfil.dni}
          initialFitMode={row.tipo === "presentacion" ? "fit-width" : "custom"}
        />
      ) : (
        <VideoPlayerShell
          key={row.id}
          materialId={row.id}
          title={row.tituloVisible}
          initialDurationSeconds={row.duracionSegundos}
          watermarkEmail={guard.perfil.email}
          watermarkDni={guard.perfil.dni}
          sourceMode={isMp4Video ? "mp4" : "hls"}
        />
      )}
    </main>
  );
}
