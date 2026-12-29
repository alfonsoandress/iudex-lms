import { and, desc, eq, isNull } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques } from "@/db/schema/curriculum";
import {
  evaluaciones,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import { mensajesTutoria, solicitudesCopiaPdf } from "@/db/schema/operations";
import {
  calculateEvaluationScore,
  resolveModalidadExamen,
} from "@/lib/evaluation/scoring";

type Db = DatabaseConnection["db"];

export interface TeacherAnalyticsOverview {
  alumnosActivos: number;
  intentosCompletados: number;
  notaMediaSobre10: number;
  solicitudesPdfPendientes: number;
  mensajesNoLeidos: number;
  preguntasMasFalladas: Array<{
    preguntaId: string;
    enunciado: string;
    evaluacionTitulo: string;
    totalFallos: number;
  }>;
}

/**
 * Computes academic evaluation and portal analytics for the teacher dashboard
 * strictly from student test attempts, tutoring inbox, and PDF requests.
 */
export async function getTeacherAnalyticsOverview(
  db: Db,
  actor: ActorContext,
): Promise<TeacherAnalyticsOverview> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const [
    students,
    evalSessions,
    questionCounts,
    pendingPdfReqs,
    unreadMessages,
    wrongAnswers,
  ] = await Promise.all([
    db
      .select({ id: perfiles.id })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "alumno"), eq(perfiles.activo, true))),
    db
      .select({
        id: sesionesEvaluacion.id,
        evaluacionId: sesionesEvaluacion.evaluacionId,
        aciertos: sesionesEvaluacion.aciertos,
        fallos: sesionesEvaluacion.fallos,
        cuerpoOposicion: perfiles.cuerpoOposicion,
        evalTipo: evaluaciones.tipo,
        evalSlug: evaluaciones.slug,
        bloqueSlug: bloques.slug,
        bloqueTitulo: bloques.tituloVisible,
      })
      .from(sesionesEvaluacion)
      .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
      .innerJoin(
        evaluaciones,
        eq(evaluaciones.id, sesionesEvaluacion.evaluacionId),
      )
      .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
      .where(
        and(
          eq(sesionesEvaluacion.estado, "completada"),
          eq(perfiles.rol, "alumno"),
        ),
      ),
    db.select({ evaluacionId: preguntas.evaluacionId }).from(preguntas),
    db
      .select({ id: solicitudesCopiaPdf.id })
      .from(solicitudesCopiaPdf)
      .where(eq(solicitudesCopiaPdf.estado, "pendiente")),
    db
      .select({
        alumnoId: mensajesTutoria.alumnoId,
        emisorId: mensajesTutoria.emisorId,
      })
      .from(mensajesTutoria)
      .where(isNull(mensajesTutoria.leidoEn)),
    db
      .select({
        preguntaId: preguntas.id,
        enunciado: preguntas.enunciado,
        evaluacionTitulo: evaluaciones.tituloVisible,
      })
      .from(respuestasEvaluacion)
      .innerJoin(
        sesionesEvaluacion,
        eq(sesionesEvaluacion.id, respuestasEvaluacion.sesionId),
      )
      .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
      .innerJoin(preguntas, eq(preguntas.id, respuestasEvaluacion.preguntaId))
      .innerJoin(evaluaciones, eq(evaluaciones.id, preguntas.evaluacionId))
      .where(
        and(
          eq(respuestasEvaluacion.esCorrecta, false),
          eq(sesionesEvaluacion.estado, "completada"),
          eq(perfiles.rol, "alumno"),
        ),
      )
      .orderBy(desc(respuestasEvaluacion.respondidoEn)),
  ]);

  const totalQuestionsByEval = new Map<string, number>();
  for (const q of questionCounts) {
    totalQuestionsByEval.set(
      q.evaluacionId,
      (totalQuestionsByEval.get(q.evaluacionId) ?? 0) + 1,
    );
  }

  let scoreSum = 0;
  for (const ev of evalSessions) {
    const total = totalQuestionsByEval.get(ev.evaluacionId) ?? 0;
    const score = calculateEvaluationScore({
      totalPreguntas: total,
      aciertos: ev.aciertos,
      fallos: ev.fallos,
      cuerpo: ev.cuerpoOposicion,
      modalidad: resolveModalidadExamen({
        tipo: ev.evalTipo,
        bloqueSlug: ev.bloqueSlug,
        bloqueTitulo: ev.bloqueTitulo,
        evaluacionSlug: ev.evalSlug,
      }),
    });
    scoreSum += score.notaSobre10;
  }

  const notaMediaSobre10 =
    evalSessions.length > 0
      ? Math.round((scoreSum / evalSessions.length) * 100) / 100
      : 0;

  const missMap = new Map<
    string,
    {
      preguntaId: string;
      enunciado: string;
      evaluacionTitulo: string;
      totalFallos: number;
    }
  >();

  for (const w of wrongAnswers) {
    const existing = missMap.get(w.preguntaId);
    if (!existing) {
      missMap.set(w.preguntaId, { ...w, totalFallos: 1 });
    } else {
      existing.totalFallos += 1;
    }
  }

  const preguntasMasFalladas = [...missMap.values()]
    .sort((a, b) => b.totalFallos - a.totalFallos)
    .slice(0, 5);

  const mensajesNoLeidos = unreadMessages.filter(
    (m) => m.emisorId === m.alumnoId,
  ).length;

  return {
    alumnosActivos: students.length,
    intentosCompletados: evalSessions.length,
    notaMediaSobre10,
    solicitudesPdfPendientes: pendingPdfReqs.length,
    mensajesNoLeidos,
    preguntasMasFalladas,
  };
}
