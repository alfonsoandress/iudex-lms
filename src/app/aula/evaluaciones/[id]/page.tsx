import { count, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamRunnerClient } from "@/components/evaluation/ExamRunnerClient";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import { evaluaciones, preguntas } from "@/db/schema/evaluation";
import { getDb } from "@/db/singleton";
import { canStudentAccessBloque } from "@/lib/aula/enrollment-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  evaluateCalendarState,
  formatMadridDateTime,
} from "@/lib/calendar/madrid";
import { listOwnEvaluationAttempts } from "@/lib/evaluation/evaluation-service";
import {
  getScoringRule,
  resolveModalidadExamen,
} from "@/lib/evaluation/scoring";

export default async function AulaEvaluacionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "alumno" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const { id } = await params;
  const db = getDb();
  const [ev] = await db
    .select()
    .from(evaluaciones)
    .where(eq(evaluaciones.id, id))
    .limit(1);

  if (!ev) {
    notFound();
  }

  if (ev.bloqueId) {
    const enrolled = await canStudentAccessBloque(
      db,
      guard.perfil.id,
      ev.bloqueId,
    );
    if (!enrolled) {
      notFound();
    }
  }

  const accessState = evaluateCalendarState(ev);
  if (accessState === "oculto") {
    notFound();
  }

  const folderChain = ev.subtemaId
    ? (
        await db
          .select({
            subtemaId: subtemas.id,
            subtemaTitulo: subtemas.tituloVisible,
            temaId: temas.id,
            temaTitulo: temas.tituloVisible,
            bloqueId: bloques.id,
            bloqueSlug: bloques.slug,
            bloqueTitulo: bloques.tituloVisible,
          })
          .from(subtemas)
          .innerJoin(temas, eq(temas.id, subtemas.temaId))
          .innerJoin(bloques, eq(bloques.id, temas.bloqueId))
          .where(eq(subtemas.id, ev.subtemaId))
          .limit(1)
      )[0] ?? null
    : null;

  const isSyntheticWrapper =
    folderChain !== null &&
    (folderChain.subtemaTitulo.trim().toLowerCase() === "documentos" ||
      folderChain.subtemaTitulo.trim().toLowerCase() === "archivos");

  const bloqueHref = folderChain
    ? `/aula?bloque=${encodeURIComponent(folderChain.bloqueId)}#archivos`
    : "/aula#archivos";
  const temaHref = folderChain
    ? `/aula?bloque=${encodeURIComponent(folderChain.bloqueId)}&tema=${encodeURIComponent(folderChain.temaId)}#archivos`
    : "/aula#archivos";
  const parentFolderHref = folderChain
    ? isSyntheticWrapper
      ? temaHref
      : `/aula?bloque=${encodeURIComponent(folderChain.bloqueId)}&tema=${encodeURIComponent(folderChain.temaId)}&subtema=${encodeURIComponent(folderChain.subtemaId)}#archivos`
    : "/aula#archivos";
  const parentFolderName = folderChain
    ? isSyntheticWrapper
      ? folderChain.temaTitulo
      : folderChain.subtemaTitulo
    : "Explorador de Archivos";

  if (accessState === "proximo") {
    return (
      <main className="mx-auto max-w-2xl py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Calendario Docente
          </p>
          <h1 className="mt-2 text-2xl font-bold text-iudex-primary">
            {ev.tituloVisible}
          </h1>
          <p className="mt-4 text-sm text-slate-600">
            Este formulario aún no está desbloqueado. Estará disponible el:
          </p>
          {ev.fechaPublicacion ? (
            <p className="mt-4 inline-block rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-900">
              {formatMadridDateTime(ev.fechaPublicacion)} (hora de Madrid)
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

  const [[questionCountRow], ownAttempts] = await Promise.all([
    db
      .select({ total: count() })
      .from(preguntas)
      .where(eq(preguntas.evaluacionId, ev.id)),
    listOwnEvaluationAttempts(
      db,
      {
        perfilId: guard.perfil.id,
        rol: guard.perfil.rol,
        activo: guard.perfil.activo,
        politicaAceptada: guard.perfil.politicaAceptada,
      },
      ev.id,
    ),
  ]);

  const serializedAttempts = (ownAttempts ?? []).map((item) => ({
    ...item,
    inicioEn: item.inicioEn.toISOString(),
    finEn: item.finEn ? item.finEn.toISOString() : null,
  }));
  const hasActiveAttempt = serializedAttempts.some(
    (item) => item.estado === "en_curso",
  );

  const directBloqueRow =
    !folderChain && ev.bloqueId
      ? (
          await db
            .select({ slug: bloques.slug, tituloVisible: bloques.tituloVisible })
            .from(bloques)
            .where(eq(bloques.id, ev.bloqueId))
            .limit(1)
        )[0] ?? null
      : null;

  const modalidad = resolveModalidadExamen({
    tipo: ev.tipo,
    bloqueSlug: folderChain?.bloqueSlug ?? directBloqueRow?.slug,
    bloqueTitulo: folderChain?.bloqueTitulo ?? directBloqueRow?.tituloVisible,
    evaluacionSlug: ev.slug,
  });
  const scoringRule = getScoringRule(guard.perfil.cuerpoOposicion, modalidad);

  const totalPreguntas = Number(questionCountRow?.total ?? 0);
  const maxPoints = Math.round(totalPreguntas * scoringRule.puntosAcierto * 100) / 100;

  return (
    <main className="space-y-6">
      {folderChain ? (
        <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4 text-xs font-medium text-slate-500">
          <Link
            href={parentFolderHref}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            ← Volver a {parentFolderName}
          </Link>

          <nav
            aria-label="Ruta del formulario"
            className="flex flex-wrap items-center gap-1"
          >
            <Link
              href="/aula#archivos"
              className="hover:text-iudex-primary hover:underline"
            >
              Inicio
            </Link>
            <span>/</span>
            <Link
              href={bloqueHref}
              className="hover:text-iudex-primary hover:underline"
            >
              {folderChain.bloqueTitulo}
            </Link>
            <span>/</span>
            <Link
              href={temaHref}
              className="hover:text-iudex-primary hover:underline"
            >
              {folderChain.temaTitulo}
            </Link>
            {!isSyntheticWrapper ? (
              <>
                <span>/</span>
                <Link
                  href={parentFolderHref}
                  className="hover:text-iudex-primary hover:underline"
                >
                  {folderChain.subtemaTitulo}
                </Link>
              </>
            ) : null}
            <span>/</span>
            <span className="font-semibold text-iudex-primary">
              {ev.tituloVisible}
            </span>
          </nav>
        </header>
      ) : null}

      <ExamRunnerClient
        evaluacionId={ev.id}
        tituloVisible={ev.tituloVisible}
        esCasoPractico={ev.tipo === "caso_practico"}
        instrucciones={ev.instrucciones}
        totalPreguntas={totalPreguntas}
        scoringRuleLabel={scoringRule.etiquetaCorta}
        scoringContextLabel={`${scoringRule.cuerpoLabel} · ${scoringRule.modalidadLabel} · Máx. ${Number.isInteger(maxPoints) ? maxPoints : maxPoints.toFixed(2)} pts`}
        hasActiveAttempt={hasActiveAttempt}
        initialAttempts={serializedAttempts}
        backHref={parentFolderHref}
        backLabel={`Volver a ${parentFolderName}`}
      />
    </main>
  );
}
