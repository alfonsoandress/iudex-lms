import { asc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  TeacherEvaluationWorkspaceClient,
  type TeacherEvalTab,
} from "@/components/profesor/TeacherEvaluationWorkspaceClient";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { getDb } from "@/db/singleton";
import { getEvaluationInternalResults } from "@/lib/admin/results-service";
import { requirePortalSession } from "@/lib/auth/route-guard";
import { listOwnEvaluationAttempts } from "@/lib/evaluation/evaluation-service";
import {
  getScoringRule,
  resolveModalidadExamen,
} from "@/lib/evaluation/scoring";

function parseInitialTab(tab?: string): TeacherEvalTab {
  if (tab === "hacer" || tab === "plantilla" || tab === "resultados") {
    return tab;
  }
  return "resultados";
}

export default async function ProfesorEvaluacionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
  if (guard.status === "blocked_device") {
    return null;
  }

  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = getDb();
  const [ev] = await db
    .select()
    .from(evaluaciones)
    .where(eq(evaluaciones.id, id))
    .limit(1);

  if (!ev) {
    notFound();
  }

  const actor = {
    perfilId: guard.perfil.id,
    rol: guard.perfil.rol,
    activo: guard.perfil.activo,
    politicaAceptada: guard.perfil.politicaAceptada,
  };

  const [folderChain, questionRows, internalResults, teacherAttempts] =
    await Promise.all([
      ev.subtemaId
        ? db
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
            .then((rows) => rows[0] ?? null)
        : Promise.resolve(null),
      db
        .select()
        .from(preguntas)
        .where(eq(preguntas.evaluacionId, ev.id))
        .orderBy(asc(preguntas.orden)),
      getEvaluationInternalResults(db, actor, ev.id),
      listOwnEvaluationAttempts(db, actor, ev.id),
    ]);

  if (!internalResults) {
    notFound();
  }

  const questionIds = questionRows.map((q) => q.id);
  const optionRows =
    questionIds.length > 0
      ? await db
          .select()
          .from(opcionesRespuesta)
          .where(inArray(opcionesRespuesta.preguntaId, questionIds))
          .orderBy(asc(opcionesRespuesta.orden))
      : [];

  const optionsByQuestion = new Map<
    string,
    Array<(typeof optionRows)[number]>
  >();
  for (const opt of optionRows) {
    const list = optionsByQuestion.get(opt.preguntaId) ?? [];
    list.push(opt);
    optionsByQuestion.set(opt.preguntaId, list);
  }

  const isSyntheticWrapper =
    folderChain !== null &&
    (folderChain.subtemaTitulo.trim().toLowerCase() === "documentos" ||
      folderChain.subtemaTitulo.trim().toLowerCase() === "archivos");

  const bloqueHref = folderChain
    ? `/profesor?bloque=${encodeURIComponent(folderChain.bloqueId)}#archivos`
    : "/profesor#archivos";
  const temaHref = folderChain
    ? `/profesor?bloque=${encodeURIComponent(folderChain.bloqueId)}&tema=${encodeURIComponent(folderChain.temaId)}#archivos`
    : "/profesor#archivos";
  const parentFolderHref = folderChain
    ? isSyntheticWrapper
      ? temaHref
      : `/profesor?bloque=${encodeURIComponent(folderChain.bloqueId)}&tema=${encodeURIComponent(folderChain.temaId)}&subtema=${encodeURIComponent(folderChain.subtemaId)}#archivos`
    : "/profesor#archivos";
  const parentFolderName = folderChain
    ? isSyntheticWrapper
      ? folderChain.temaTitulo
      : folderChain.subtemaTitulo
    : "Explorador de Archivos";

  const serializedResults = {
    ...internalResults,
    preguntasAnalisis: internalResults.preguntasAnalisis.map((q) => ({
      ...q,
      alumnosQueFallaron: q.alumnosQueFallaron.map((st) => ({
        ...st,
        ultimoFalloEn: st.ultimoFalloEn.toISOString(),
      })),
    })),
    intentosAlumnos: internalResults.intentosAlumnos.map((att) => ({
      ...att,
      inicioEn: att.inicioEn.toISOString(),
      finEn: att.finEn ? att.finEn.toISOString() : null,
    })),
    resumenPorAlumno: internalResults.resumenPorAlumno.map((st) => ({
      ...st,
      ultimoIntentoEn: st.ultimoIntentoEn.toISOString(),
    })),
  };

  const serializedTemplate = questionRows.map((q) => ({
    id: q.id,
    orden: q.orden,
    enunciado: q.enunciado,
    explicacion: q.explicacion,
    referenciaLegal: q.referenciaLegal,
    opciones: (optionsByQuestion.get(q.id) ?? []).map((opt) => ({
      id: opt.id,
      orden: opt.orden,
      texto: opt.texto,
      esCorrecta: opt.esCorrecta,
    })),
  }));

  const serializedTeacherAttempts = (teacherAttempts ?? []).map((a) => ({
    ...a,
    inicioEn: a.inicioEn.toISOString(),
    finEn: a.finEn ? a.finEn.toISOString() : null,
  }));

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
  const teacherScoringRule = getScoringRule(
    guard.perfil.cuerpoOposicion,
    modalidad,
  );
  const teacherMaxPoints =
    Math.round(questionRows.length * teacherScoringRule.puntosAcierto * 100) /
    100;

  return (
    <main className="space-y-6">
      <header className="space-y-3 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={parentFolderHref}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              ← Volver a {parentFolderName}
            </Link>

            {folderChain ? (
              <nav
                aria-label="Ruta del formulario"
                className="flex flex-wrap items-center gap-1"
              >
                <Link
                  href="/profesor#archivos"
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
            ) : null}
          </div>

          <Link
            href="/profesor/resultados"
            className="text-xs font-semibold text-iudex-primary hover:underline"
          >
            Todos los resultados →
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
              Vista Docente ·{" "}
              {ev.tipo === "caso_practico"
                ? "Caso Práctico Interactivo"
                : "Formulario de Test Interactivo"}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-iudex-primary">
              {ev.tituloVisible}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              {questionRows.length} preguntas
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
              Estado: {ev.estadoVisibilidad}
            </span>
          </div>
        </div>
      </header>

      <TeacherEvaluationWorkspaceClient
        initialTab={parseInitialTab(sp.tab)}
        evaluacion={{
          id: ev.id,
          tituloVisible: ev.tituloVisible,
          tipo: ev.tipo,
          instrucciones: ev.instrucciones,
          enunciadoCompartido: ev.enunciadoCompartido,
          estadoVisibilidad: ev.estadoVisibilidad,
          totalPreguntas: questionRows.length,
          scoringRuleLabel: teacherScoringRule.etiquetaCorta,
          scoringContextLabel: `${teacherScoringRule.cuerpoLabel} · ${teacherScoringRule.modalidadLabel} · Máx. ${Number.isInteger(teacherMaxPoints) ? teacherMaxPoints : teacherMaxPoints.toFixed(2)} pts`,
        }}
        results={serializedResults}
        questionsTemplate={serializedTemplate}
        teacherOwnAttempts={serializedTeacherAttempts}
        backHref={parentFolderHref}
        backLabel={`Volver a ${parentFolderName}`}
      />
    </main>
  );
}
