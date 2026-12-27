import { asc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export default async function ProfesorEvaluacionPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const guard = await requirePortalSession({ requiredRole: "profesor" });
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

  const [folderChain, questionRows] = await Promise.all([
    ev.subtemaId
      ? db
          .select({
            subtemaId: subtemas.id,
            subtemaTitulo: subtemas.tituloVisible,
            temaId: temas.id,
            temaTitulo: temas.tituloVisible,
            bloqueId: bloques.id,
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
  ]);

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

      {ev.enunciadoCompartido ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold tracking-wider text-iudex-accent uppercase">
            Supuesto de Hecho
          </p>
          <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {ev.enunciadoCompartido}
          </div>
        </section>
      ) : null}

      <section className="space-y-4">
        {questionRows.map((q) => {
          const opts = optionsByQuestion.get(q.id) ?? [];
          return (
            <article
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-sm font-semibold leading-relaxed text-slate-900">
                {q.orden}. {q.enunciado}
              </h2>
              <ul className="mt-3 space-y-1.5">
                {opts.map((opt, idx) => (
                  <li
                    key={opt.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-sm ${
                      opt.esCorrecta
                        ? "border-emerald-300 bg-emerald-50 font-medium text-emerald-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <span>
                      <strong className="mr-2">
                        {OPTION_LETTERS[idx] ?? idx + 1})
                      </strong>
                      {opt.texto}
                    </span>
                    {opt.esCorrecta ? (
                      <span className="shrink-0 text-xs font-semibold text-emerald-700">
                        ✓ Correcta
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </section>
    </main>
  );
}
