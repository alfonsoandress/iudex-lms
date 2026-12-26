import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PdfCopyRequestPanel } from "@/components/aula/PdfCopyRequestPanel";
import { PdfViewerShell } from "@/components/media/PdfViewerShell";
import { VideoPlayerShell } from "@/components/media/VideoPlayerShell";
import { getDb } from "@/db/singleton";
import { materiales } from "@/db/schema/curriculum";
import { entregasPdf, solicitudesCopiaPdf } from "@/db/schema/operations";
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
  const [material] = await getDb()
    .select({
      id: materiales.id,
      tipo: materiales.tipo,
      claveAlmacenamiento: materiales.claveAlmacenamiento,
      tituloVisible: materiales.tituloVisible,
      nombreDescarga: materiales.nombreDescarga,
      duracionSegundos: materiales.duracionSegundos,
      estadoVisibilidad: materiales.estadoVisibilidad,
      fechaPublicacion: materiales.fechaPublicacion,
    })
    .from(materiales)
    .where(eq(materiales.id, id))
    .limit(1);

  if (!material) {
    notFound();
  }

  const isTeacher = guard.perfil.rol === "profesor";
  const accessState = isTeacher
    ? "disponible"
    : evaluateCalendarState(material);
  if (accessState === "oculto") {
    notFound();
  }

  if (accessState === "proximo") {
    return (
      <main className="mx-auto max-w-2xl py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Calendario Docente
          </p>
          <h1 className="mt-2 text-2xl font-bold text-iudex-primary">
            {material.tituloVisible}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Este material todavía no ha sido desbloqueado en el calendario de
            estudio. Estará disponible automáticamente a partir de la fecha
            programada:
          </p>
          {material.fechaPublicacion ? (
            <p className="mt-4 inline-block rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-900">
              {formatMadridDateTime(material.fechaPublicacion)} (hora de Madrid)
            </p>
          ) : null}
          <div className="mt-8">
            <Link
              href="/aula"
              className="text-sm font-medium text-iudex-primary underline-offset-4 hover:underline"
            >
              ← Volver al inicio del Aula
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const isPdfMaterial =
    material.tipo === "pdf" || material.tipo === "esquema";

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
              eq(solicitudesCopiaPdf.materialId, material.id),
            ),
          )
          .orderBy(desc(solicitudesCopiaPdf.solicitadoEn))
          .limit(1)
      )[0] ?? null
    : null;

  const isMp4Video = material.claveAlmacenamiento.toLowerCase().endsWith(".mp4");

  return (
    <main className="space-y-6">
      <header className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <Link
            href={isTeacher ? "/profesor#archivos" : "/aula#archivos"}
            className="text-xs font-semibold text-iudex-accent hover:underline"
          >
            ← Volver al Explorador de Archivos
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-iudex-primary">
            {material.tituloVisible}
          </h1>
        </div>
      </header>

      {isPdfMaterial ? (
        <>
          <PdfViewerShell
            materialId={material.id}
            title={material.tituloVisible}
            watermarkEmail={guard.perfil.email}
            watermarkDni={guard.perfil.dni}
          />
          {!isTeacher ? (
            <PdfCopyRequestPanel
              materialId={material.id}
              initialRequest={
                latestRequest
                  ? {
                      id: latestRequest.id,
                      estado: latestRequest.estado,
                      nombreDescarga: material.nombreDescarga,
                      motivoRechazo: latestRequest.motivoRechazo,
                      expiraEnIso: latestRequest.expiraEn
                        ? latestRequest.expiraEn.toISOString()
                        : null,
                    }
                  : null
              }
            />
          ) : null}
        </>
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
