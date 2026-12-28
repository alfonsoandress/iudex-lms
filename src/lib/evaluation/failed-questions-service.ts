import { and, desc, eq, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";

type Db = DatabaseConnection["db"];

export interface FailedQuestionNotebookItem {
  preguntaId: string;
  numeroPregunta: number;
  evaluacionId: string;
  evaluacionTitulo: string;
  enunciado: string;
  explicacion: string | null;
  referenciaLegal: string | null;
  vecesFallada: number;
  ultimoFalloEn: Date;
  ultimaOpcionMarcada: string | null;
  opcionCorrecta: string | null;
}

/**
 * Builds the student's personal failed-questions study notebook strictly from
 * their own completed evaluation attempts, ranked by miss frequency and recency.
 */
export async function listStudentFailedQuestions(
  db: Db,
  actor: ActorContext,
  limit: number = 100,
): Promise<FailedQuestionNotebookItem[]> {
  assertAuthorizedActor(actor);

  const wrongRows = await db
    .select({
      preguntaId: preguntas.id,
      numeroPregunta: preguntas.orden,
      evaluacionId: evaluaciones.id,
      evaluacionTitulo: evaluaciones.tituloVisible,
      enunciado: preguntas.enunciado,
      explicacion: preguntas.explicacion,
      referenciaLegal: preguntas.referenciaLegal,
      opcionMarcadaId: respuestasEvaluacion.opcionId,
      respondidoEn: respuestasEvaluacion.respondidoEn,
    })
    .from(respuestasEvaluacion)
    .innerJoin(
      sesionesEvaluacion,
      eq(sesionesEvaluacion.id, respuestasEvaluacion.sesionId),
    )
    .innerJoin(preguntas, eq(preguntas.id, respuestasEvaluacion.preguntaId))
    .innerJoin(evaluaciones, eq(evaluaciones.id, preguntas.evaluacionId))
    .where(
      and(
        eq(sesionesEvaluacion.perfilId, actor.perfilId),
        eq(sesionesEvaluacion.estado, "completada"),
        eq(respuestasEvaluacion.esCorrecta, false),
      ),
    )
    .orderBy(desc(respuestasEvaluacion.respondidoEn));

  if (wrongRows.length === 0) {
    return [];
  }

  const aggregated = new Map<
    string,
    {
      preguntaId: string;
      numeroPregunta: number;
      evaluacionId: string;
      evaluacionTitulo: string;
      enunciado: string;
      explicacion: string | null;
      referenciaLegal: string | null;
      vecesFallada: number;
      ultimoFalloEn: Date;
      ultimaOpcionMarcadaId: string | null;
    }
  >();

  for (const row of wrongRows) {
    if (row.opcionMarcadaId === null) {
      continue;
    }
    const existing = aggregated.get(row.preguntaId);
    if (!existing) {
      aggregated.set(row.preguntaId, {
        preguntaId: row.preguntaId,
        numeroPregunta: row.numeroPregunta,
        evaluacionId: row.evaluacionId,
        evaluacionTitulo: row.evaluacionTitulo,
        enunciado: row.enunciado,
        explicacion: row.explicacion,
        referenciaLegal: row.referenciaLegal,
        vecesFallada: 1,
        ultimoFalloEn: row.respondidoEn,
        ultimaOpcionMarcadaId: row.opcionMarcadaId,
      });
    } else {
      existing.vecesFallada += 1;
      if (row.respondidoEn.getTime() > existing.ultimoFalloEn.getTime()) {
        existing.ultimoFalloEn = row.respondidoEn;
        existing.ultimaOpcionMarcadaId = row.opcionMarcadaId;
      }
    }
  }

  const sorted = [...aggregated.values()]
    .sort((a, b) => {
      if (b.vecesFallada !== a.vecesFallada) {
        return b.vecesFallada - a.vecesFallada;
      }
      return b.ultimoFalloEn.getTime() - a.ultimoFalloEn.getTime();
    })
    .slice(0, Math.max(1, limit));

  if (sorted.length === 0) {
    return [];
  }

  const preguntaIds = sorted.map((item) => item.preguntaId);
  const optionRows = await db
    .select({
      id: opcionesRespuesta.id,
      preguntaId: opcionesRespuesta.preguntaId,
      texto: opcionesRespuesta.texto,
      esCorrecta: opcionesRespuesta.esCorrecta,
    })
    .from(opcionesRespuesta)
    .where(inArray(opcionesRespuesta.preguntaId, preguntaIds));

  const textByOptionId = new Map<string, string>();
  const correctTextByQuestionId = new Map<string, string>();
  for (const opt of optionRows) {
    textByOptionId.set(opt.id, opt.texto);
    if (opt.esCorrecta) {
      correctTextByQuestionId.set(opt.preguntaId, opt.texto);
    }
  }

  return sorted.map((item) => ({
    preguntaId: item.preguntaId,
    numeroPregunta: item.numeroPregunta,
    evaluacionId: item.evaluacionId,
    evaluacionTitulo: item.evaluacionTitulo,
    enunciado: item.enunciado,
    explicacion: item.explicacion,
    referenciaLegal: item.referenciaLegal,
    vecesFallada: item.vecesFallada,
    ultimoFalloEn: item.ultimoFalloEn,
    ultimaOpcionMarcada: item.ultimaOpcionMarcadaId
      ? (textByOptionId.get(item.ultimaOpcionMarcadaId) ?? null)
      : null,
    opcionCorrecta: correctTextByQuestionId.get(item.preguntaId) ?? null,
  }));
}
