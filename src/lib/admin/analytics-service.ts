import { and, desc, eq, isNull } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import {
  evaluaciones,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import { mensajesTutoria, solicitudesCopiaPdf } from "@/db/schema/operations";
import { calculateEvaluationScore } from "@/lib/evaluation/scoring";
import { ONLINE_PRESENCE_WINDOW_MS } from "@/lib/tutoring/tutoring-service";

type Db = DatabaseConnection["db"];

const INACTIVITY_ALERT_MS = 7 * 24 * 60 * 60 * 1000;

export interface TeacherAnalyticsOverview {
  alumnosActivos: number;
  alumnosOnlineAhora: number;
  minutosEstudioTotales: number;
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
  alertasInactividad: Array<{
    perfilId: string;
    nombre: string;
    email: string;
    ultimoAcceso: Date | null;
  }>;
}

/**
 * Computes real-time academic and engagement analytics for the teacher dashboard.
 */
export async function getTeacherAnalyticsOverview(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<TeacherAnalyticsOverview> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required");
  }

  const [
    students,
    studySessions,
    evalSessions,
    questionCounts,
    pendingPdfReqs,
    unreadMessages,
    wrongAnswers,
  ] = await Promise.all([
    db
      .select({
        id: perfiles.id,
        nombre: perfiles.nombre,
        email: perfiles.email,
      })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "alumno"), eq(perfiles.activo, true))),
    db
      .select({
        perfilId: sesionesEstudio.perfilId,
        estado: sesionesEstudio.estado,
        inicioEn: sesionesEstudio.inicioEn,
        ultimoLatidoEn: sesionesEstudio.ultimoLatidoEn,
        finEfectivoEn: sesionesEstudio.finEfectivoEn,
      })
      .from(sesionesEstudio)
      .innerJoin(perfiles, eq(perfiles.id, sesionesEstudio.perfilId))
      .where(eq(perfiles.rol, "alumno")),
    db
      .select({
        id: sesionesEvaluacion.id,
        evaluacionId: sesionesEvaluacion.evaluacionId,
        aciertos: sesionesEvaluacion.aciertos,
        fallos: sesionesEvaluacion.fallos,
      })
      .from(sesionesEvaluacion)
      .innerJoin(perfiles, eq(perfiles.id, sesionesEvaluacion.perfilId))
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

  const onlineCutoff = now.getTime() - ONLINE_PRESENCE_WINDOW_MS;
  const onlineSet = new Set<string>();
  const latestAccessByStudent = new Map<string, Date>();
  let totalStudyMs = 0;

  for (const s of studySessions) {
    const endMs = (s.finEfectivoEn ?? s.ultimoLatidoEn).getTime();
    const durationMs = Math.max(0, endMs - s.inicioEn.getTime());
    totalStudyMs += durationMs;

    if (s.estado === "activa" && s.ultimoLatidoEn.getTime() >= onlineCutoff) {
      onlineSet.add(s.perfilId);
    }

    const prev = latestAccessByStudent.get(s.perfilId);
    if (!prev || s.ultimoLatidoEn.getTime() > prev.getTime()) {
      latestAccessByStudent.set(s.perfilId, s.ultimoLatidoEn);
    }
  }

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

  const inactivityCutoff = now.getTime() - INACTIVITY_ALERT_MS;
  const alertasInactividad = students
    .map((st) => ({
      perfilId: st.id,
      nombre: st.nombre,
      email: st.email,
      ultimoAcceso: latestAccessByStudent.get(st.id) ?? null,
    }))
    .filter(
      (st) =>
        st.ultimoAcceso === null ||
        st.ultimoAcceso.getTime() < inactivityCutoff,
    );

  const mensajesNoLeidos = unreadMessages.filter(
    (m) => m.emisorId === m.alumnoId,
  ).length;

  return {
    alumnosActivos: students.length,
    alumnosOnlineAhora: onlineSet.size,
    minutosEstudioTotales: Math.round(totalStudyMs / 60_000),
    intentosCompletados: evalSessions.length,
    notaMediaSobre10,
    solicitudesPdfPendientes: pendingPdfReqs.length,
    mensajesNoLeidos,
    preguntasMasFalladas,
    alertasInactividad,
  };
}
