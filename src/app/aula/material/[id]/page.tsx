import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PdfCopyRequestPanel } from "@/components/aula/PdfCopyRequestPanel";
import { PdfViewerShell } from "@/components/media/PdfViewerShell";
import { VideoPlayerShell } from "@/components/media/VideoPlayerShell";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { entregasPdf, solicitudesCopiaPdf } from "@/db/schema/operations";
import { getDb } from "@/db/singleton";
import { canStudentAccessBloque } from "@/lib/aula/enrollment-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  evaluateCalendarState,
  formatMadridDateTime,
} from "@/lib/calendar/madrid";

export default async function AulaMaterialPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const { id } = await params;
  const [row] = await getDb()
    .select({
      id: materiales.id,
      tipo: materiales.tipo,
      claveAlmacenamiento: materiales.claveAlmacenamiento,
      tituloVisible: materiales.tituloVisible,
      nombreDescarga: materiales.nombreDescarga,
      duracionSegundos: materiales.duracionSegundos,
      estadoVisibilidad: materiales.estadoVisibilidad,
      fechaPublicacion: materiales.fechaPublicacion,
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

  const enrolled = await canStudentAccessBloque(
    getDb(),
    guard.perfil.id,
    row.bloqueId,
  );
  if (!enrolled) {
    notFound();
  }

  const accessState = evaluateCalendarState(row);
  if (accessState === "oculto") {
    notFound();
  }

  const isSyntheticWrapper =
    row.subtemaTitulo.trim().toLowerCase() === "documentos" ||
    row.subtemaTitulo.trim().toLowerCase() === "archivos";

  const bloqueHref = `/aula?bloque=${encodeURIComponent(row.bloqueId)}#archivos`;
  const temaHref = `/aula?bloque=${encodeURIComponent(row.bloqueId)}&tema=${encodeURIComponent(row.temaId)}#archivos`;
  const parentFolderHref = isSyntheticWrapper
    ? temaHref
    : `/aula?bloque=${encodeURIComponent(row.bloqueId)}&tema=${encodeURIComponent(row.temaId)}&subtema=${encodeURIComponent(row.subtemaId)}#archivos`;
  const parentFolderName = isSyntheticWrapper
    ? row.temaTitulo
    : row.subtemaTitulo;

  if (accessState === "proximo") {
    return (
      <main className="mx-auto max-w-2xl py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Calendario Docente
          </p>
          <h1 className="mt-2 text-2xl font-bold text-iudex-primary">
            {row.tituloVisible}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Este material todavía no ha sido desbloqueado en el calendario de
            estudio. Estará disponible automáticamente a partir de la fecha
            programada:
          </p>
          {row.fechaPublicacion ? (
            <p className="mt-4 inline-block rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-900">
              {formatMadridDateTime(row.fechaPublicacion)} (hora de Madrid)
            </p>
          ) : null}
          <div className="mt-8">
            <Link
              href={parentFolderHref}
              className="text-sm font-medium text-iudex-primary underline-offset-4 hover:underline"
            >
              ← Volver a {parentFolderName}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const isPdfMaterial =
    row.tipo === "pdf" ||
    row.tipo === "esquema" ||
    row.tipo === "presentacion" ||
    row.tipo === "preguntas_respuestas";

  const latestRequest = isPdfMaterial
    ? (
        await getDb()
          .select({
            id: solicitudesCopiaPdf.id,
            estado: solicitudesCopiaPdf.estado,
            motivoRechazo: solicitudesCopiaPdf.motivoRechazo,
            expiraEn: entregasPdf.expiraEn,
          })
          .from(solicitudesCopiaPdf)
          .leftJoin(
            entregasPdf,
            eq(entregasPdf.solicitudId, solicitudesCopiaPdf.id),
          )
          .where(
            and(
              eq(solicitudesCopiaPdf.alumnoId, guard.perfil.id),
              eq(solicitudesCopiaPdf.materialId, row.id),
            ),
          )
          .orderBy(desc(solicitudesCopiaPdf.solicitadoEn))
          .limit(1)
      )[0] ?? null
    : null;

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
            <Link href="/aula#archivos" className="hover:text-iudex-primary hover:underline">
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

        <h1 className="text-2xl font-bold tracking-tight text-iudex-primary">
          {row.tituloVisible}
        </h1>
      </header>

      {isPdfMaterial ? (
        <>
          <PdfViewerShell
            materialId={row.id}
            title={row.tituloVisible}
            watermarkEmail={guard.perfil.email}
            watermarkDni={guard.perfil.dni}
            initialFitMode={row.tipo === "presentacion" ? "fit-width" : "custom"}
          />
          <PdfCopyRequestPanel
            materialId={row.id}
            initialRequest={
              latestRequest
                ? {
                    id: latestRequest.id,
                    estado: latestRequest.estado,
                    nombreDescarga: row.nombreDescarga,
                    motivoRechazo: latestRequest.motivoRechazo,
                    expiraEnIso: latestRequest.expiraEn
                      ? latestRequest.expiraEn.toISOString()
                      : null,
                  }
                : null
            }
          />
        </>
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
