import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamRunnerClient } from "@/components/evaluation/ExamRunnerClient";
import {
  evaluaciones,
  preguntas,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { getDb } from "@/db/singleton";
import { requirePortalSession } from "@/lib/auth/route-guard";
import {
  evaluateCalendarState,
  formatMadridDateTime,
} from "@/lib/calendar/madrid";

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

  const accessState = evaluateCalendarState(ev);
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
            {ev.tituloVisible}
          </h1>
          <p className="mt-4 text-sm text-slate-600">
            Esta evaluación aún no está desbloqueada. Estará disponible el:
          </p>
          {ev.fechaPublicacion ? (
            <p className="mt-4 inline-block rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-900">
              {formatMadridDateTime(ev.fechaPublicacion)} (hora de Madrid)
            </p>
          ) : null}
          <div className="mt-8">
            <Link
              href="/aula/evaluaciones"
              className="text-sm font-medium text-iudex-primary underline-offset-4 hover:underline"
            >
              ← Volver a Tests y Casos Prácticos
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const [[questionCountRow], activeSessions] = await Promise.all([
    db
      .select({ total: count() })
      .from(preguntas)
      .where(eq(preguntas.evaluacionId, ev.id)),
    db
      .select({ id: sesionesEvaluacion.id })
      .from(sesionesEvaluacion)
      .where(
        and(
          eq(sesionesEvaluacion.perfilId, guard.perfil.id),
          eq(sesionesEvaluacion.evaluacionId, ev.id),
          eq(sesionesEvaluacion.estado, "en_curso"),
        ),
      )
      .limit(1),
  ]);

  return (
    <main>
      <ExamRunnerClient
        evaluacionId={ev.id}
        tituloVisible={ev.tituloVisible}
        esCasoPractico={ev.tipo === "caso_practico"}
        instrucciones={ev.instrucciones}
        totalPreguntas={Number(questionCountRow?.total ?? 0)}
        hasActiveAttempt={activeSessions.length > 0}
      />
    </main>
  );
}
