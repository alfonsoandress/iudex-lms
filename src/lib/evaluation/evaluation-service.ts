import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
  respuestasEvaluacion,
  sesionesEvaluacion,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import { canStudentAccessBloque } from "@/lib/aula/enrollment-service";
import {
  evaluateCalendarState,
  formatMadridDateTime,
} from "@/lib/calendar/madrid";
import {
  calculateEvaluationScore,
  DEFAULT_CUERPO_OPOSICION,
  getScoringRule,
  resolveModalidadExamen,
  type CuerpoOposicion,
  type EvaluationScoreResult,
  type ModalidadExamen,
} from "./scoring";

type Db = DatabaseConnection["db"];

export type TipoEvaluacion =
  | "test_apartado"
  | "test_tema"
  | "test_repaso"
  | "test_general"
  | "caso_practico";

export interface AuthorizedEvaluationSummary {
  id: string;
  slug: string;
  tipo: TipoEvaluacion;
  modalidad: ModalidadExamen;
  tituloVisible: string;
  instrucciones: string | null;
  esCasoPractico: boolean;
  totalPreguntas: number;
  baremoEtiqueta: string;
  estadoAcceso: "disponible" | "proximo";
  fechaPublicacionMadrid: string | null;
  ultimoIntento: {
    id: string;
    estado: "en_curso" | "completada" | "congelada";
    notaSobre10: number | null;
    puntuacionOficial: number | null;
    puntuacionMaxima: number | null;
    aciertos: number;
    fallos: number;
    blancas: number;
    inicioEn: Date;
    finEn: Date | null;
  } | null;
}

export interface ActiveExamOption {
  id: string;
  orden: number;
  texto: string;
}

export interface ActiveExamQuestion {
  id: string;
  orden: number;
  enunciado: string;
  opciones: ActiveExamOption[];
  opcionSeleccionadaId: string | null;
}

export interface ActiveEvaluationSessionPayload {
  sesionId: string;
  evaluacion: {
    id: string;
    slug: string;
    tipo: TipoEvaluacion;
    tituloVisible: string;
    instrucciones: string | null;
    enunciadoCompartido: string | null;
    esCasoPractico: boolean;
  };
  estado: "en_curso";
  inicioEn: Date;
  preguntas: ActiveExamQuestion[];
}

export type StartEvaluationResult =
  | { status: "not_found_or_locked" }
  | { status: "empty_evaluation" }
  | {
      status: "started" | "resumed";
      session: ActiveEvaluationSessionPayload;
    };

export type SaveAnswerResult =
  | { status: "session_not_found" }
  | { status: "session_not_active"; estado: "completada" | "congelada" }
  | { status: "invalid_question_or_option" }
  | { status: "saved"; preguntaId: string; opcionId: string | null };

export interface ReviewedQuestionItem {
  id: string;
  orden: number;
  enunciado: string;
  explicacion: string | null;
  referenciaLegal: string | null;
  opcionSeleccionadaId: string | null;
  opcionCorrectaId: string | null;
  esCorrecta: boolean | null;
  opciones: Array<{
    id: string;
    orden: number;
    texto: string;
    esCorrecta: boolean;
  }>;
}

export interface OwnEvaluationAttemptSummary {
  id: string;
  estado: "en_curso" | "completada" | "congelada";
  aciertos: number;
  fallos: number;
  blancas: number;
  totalPreguntas: number;
  notaSobre10: number | null;
  puntuacionOficial: number | null;
  puntuacionMaxima: number | null;
  porcentajeAciertos: number | null;
  inicioEn: Date;
  finEn: Date | null;
}

export interface CompletedEvaluationReview {
  sesionId: string;
  alumno?: {
    perfilId: string;
    nombre: string;
    email: string;
    cuerpoOposicion: CuerpoOposicion;
  };
  evaluacion: {
    id: string;
    slug: string;
    tipo: TipoEvaluacion;
    tituloVisible: string;
    enunciadoCompartido: string | null;
    esCasoPractico: boolean;
  };
  inicioEn: Date;
  finEn: Date;
  puntuacion: EvaluationScoreResult;
  preguntas: ReviewedQuestionItem[];
}

export type FinalizeEvaluationResult =
  | { status: "session_not_found" }
  | { status: "session_frozen" }
  | { status: "completed"; review: CompletedEvaluationReview };

/**
 * Lists published and upcoming evaluations for the authenticated actor with
 * question counts and the student's latest attempt summary.
 */
export async function listAuthorizedEvaluations(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<AuthorizedEvaluationSummary[]> {
  assertAuthorizedActor(actor);

  const [allEvals, allBloques, [actorProfile]] = await Promise.all([
    db
      .select({
        ev: evaluaciones,
        temaBloqueId: temas.bloqueId,
      })
      .from(evaluaciones)
      .leftJoin(subtemas, eq(subtemas.id, evaluaciones.subtemaId))
      .leftJoin(temas, eq(temas.id, subtemas.temaId))
      .orderBy(asc(evaluaciones.creadoEn)),
    db
      .select({
        id: bloques.id,
        slug: bloques.slug,
        tituloVisible: bloques.tituloVisible,
      })
      .from(bloques),
    db
      .select({ cuerpoOposicion: perfiles.cuerpoOposicion })
      .from(perfiles)
      .where(eq(perfiles.id, actor.perfilId))
      .limit(1),
  ]);

  const bloqueById = new Map(allBloques.map((b) => [b.id, b]));
  const actorCuerpo: CuerpoOposicion =
    actorProfile?.cuerpoOposicion ?? DEFAULT_CUERPO_OPOSICION;

  const visibleEvals = allEvals.flatMap(({ ev, temaBloqueId }) => {
    const accessState =
      actor.rol === "profesor"
        ? "disponible"
        : evaluateCalendarState(ev, now);
    if (accessState === "oculto") {
      return [];
    }
    const resolvedBloque =
      (ev.bloqueId ? bloqueById.get(ev.bloqueId) : null) ??
      (temaBloqueId ? bloqueById.get(temaBloqueId) : null);
    return [{ ev, accessState, resolvedBloque }];
  });

  if (visibleEvals.length === 0) {
    return [];
  }

  const evalIds = visibleEvals.map((item) => item.ev.id);

  const [questionRows, sessionRows] = await Promise.all([
    db
      .select({ evaluacionId: preguntas.evaluacionId })
      .from(preguntas)
      .where(inArray(preguntas.evaluacionId, evalIds)),
    db
      .select()
      .from(sesionesEvaluacion)
      .where(
        and(
          eq(sesionesEvaluacion.perfilId, actor.perfilId),
          inArray(sesionesEvaluacion.evaluacionId, evalIds),
        ),
      )
      .orderBy(desc(sesionesEvaluacion.inicioEn)),
  ]);

  const countByEval = new Map<string, number>();
  for (const row of questionRows) {
    countByEval.set(
      row.evaluacionId,
      (countByEval.get(row.evaluacionId) ?? 0) + 1,
    );
  }

  const latestSessionByEval = new Map<
    string,
    (typeof sessionRows)[number]
  >();
  for (const session of sessionRows) {
    if (!latestSessionByEval.has(session.evaluacionId)) {
      latestSessionByEval.set(session.evaluacionId, session);
    }
  }

  return visibleEvals.map(({ ev, accessState, resolvedBloque }) => {
    const totalPreguntas = countByEval.get(ev.id) ?? 0;
    const latest = latestSessionByEval.get(ev.id) ?? null;
    const modalidad = resolveModalidadExamen({
      tipo: ev.tipo,
      bloqueSlug: resolvedBloque?.slug,
      bloqueTitulo: resolvedBloque?.tituloVisible,
      evaluacionSlug: ev.slug,
    });
    const rule = getScoringRule(actorCuerpo, modalidad);

    const score =
      latest && latest.estado === "completada"
        ? calculateEvaluationScore({
            totalPreguntas,
            aciertos: latest.aciertos,
            fallos: latest.fallos,
            cuerpo: actorCuerpo,
            modalidad,
          })
        : null;

    return {
      id: ev.id,
      slug: ev.slug,
      tipo: ev.tipo,
      modalidad,
      tituloVisible: ev.tituloVisible,
      instrucciones: ev.instrucciones,
      esCasoPractico: ev.tipo === "caso_practico",
      totalPreguntas,
      baremoEtiqueta: rule.etiquetaCorta,
      estadoAcceso: accessState,
      fechaPublicacionMadrid: ev.fechaPublicacion
        ? formatMadridDateTime(ev.fechaPublicacion)
        : null,
      ultimoIntento: latest
        ? {
            id: latest.id,
            estado: latest.estado,
            notaSobre10: score ? score.notaSobre10 : null,
            puntuacionOficial: score ? score.puntuacionOficial : null,
            puntuacionMaxima: score ? score.puntuacionMaxima : null,
            aciertos: latest.aciertos,
            fallos: latest.fallos,
            blancas: latest.blancas,
            inicioEn: latest.inicioEn,
            finEn: latest.finEn,
          }
        : null,
    };
  });
}

/**
 * Starts a new exam attempt or resumes the student's existing active attempt.
 * Strictly strips correct-answer flags and legal explanations until completion.
 */
export async function startOrResumeEvaluationSession(
  db: Db,
  actor: ActorContext,
  params: {
    evaluacionId: string;
    ipHash: string;
    uaHash: string;
    now?: Date;
  },
): Promise<StartEvaluationResult> {
  assertAuthorizedActor(actor);
  const now = params.now ?? new Date();

  const [ev] = await db
    .select()
    .from(evaluaciones)
    .where(eq(evaluaciones.id, params.evaluacionId))
    .limit(1);

  if (!ev) {
    return { status: "not_found_or_locked" };
  }

  if (actor.rol === "alumno") {
    if (evaluateCalendarState(ev, now) !== "disponible") {
      return { status: "not_found_or_locked" };
    }
    if (ev.bloqueId) {
      const allowed = await canStudentAccessBloque(
        db,
        actor.perfilId,
        ev.bloqueId,
      );
      if (!allowed) {
        return { status: "not_found_or_locked" };
      }
    }
  }

  const questionRows = await db
    .select({
      id: preguntas.id,
      orden: preguntas.orden,
      enunciado: preguntas.enunciado,
    })
    .from(preguntas)
    .where(eq(preguntas.evaluacionId, ev.id))
    .orderBy(asc(preguntas.orden));

  if (questionRows.length === 0) {
    return { status: "empty_evaluation" };
  }

  const questionIds = questionRows.map((q) => q.id);
  const optionRows = await db
    .select({
      id: opcionesRespuesta.id,
      preguntaId: opcionesRespuesta.preguntaId,
      orden: opcionesRespuesta.orden,
      texto: opcionesRespuesta.texto,
    })
    .from(opcionesRespuesta)
    .where(inArray(opcionesRespuesta.preguntaId, questionIds))
    .orderBy(asc(opcionesRespuesta.orden));

  const [existingActive] = await db
    .select()
    .from(sesionesEvaluacion)
    .where(
      and(
        eq(sesionesEvaluacion.perfilId, actor.perfilId),
        eq(sesionesEvaluacion.evaluacionId, ev.id),
        eq(sesionesEvaluacion.estado, "en_curso"),
      ),
    )
    .orderBy(desc(sesionesEvaluacion.inicioEn))
    .limit(1);

  let activeSession = existingActive;
  let status: "started" | "resumed" = "resumed";

  if (!activeSession) {
    const [created] = await db
      .insert(sesionesEvaluacion)
      .values({
        perfilId: actor.perfilId,
        evaluacionId: ev.id,
        estado: "en_curso",
        ipHashInicio: params.ipHash,
        uaHashInicio: params.uaHash,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create evaluation session");
    }
    activeSession = created;
    status = "started";
  }

  const savedAnswers = await db
    .select({
      preguntaId: respuestasEvaluacion.preguntaId,
      opcionId: respuestasEvaluacion.opcionId,
    })
    .from(respuestasEvaluacion)
    .where(eq(respuestasEvaluacion.sesionId, activeSession.id));

  const answerByQuestion = new Map<string, string | null>();
  for (const ans of savedAnswers) {
    answerByQuestion.set(ans.preguntaId, ans.opcionId);
  }

  const optionsByQuestion = new Map<string, ActiveExamOption[]>();
  for (const opt of optionRows) {
    const list = optionsByQuestion.get(opt.preguntaId) ?? [];
    list.push({ id: opt.id, orden: opt.orden, texto: opt.texto });
    optionsByQuestion.set(opt.preguntaId, list);
  }

  return {
    status,
    session: {
      sesionId: activeSession.id,
      evaluacion: {
        id: ev.id,
        slug: ev.slug,
        tipo: ev.tipo,
        tituloVisible: ev.tituloVisible,
        instrucciones: ev.instrucciones,
        enunciadoCompartido: ev.enunciadoCompartido,
        esCasoPractico: ev.tipo === "caso_practico",
      },
      estado: "en_curso",
      inicioEn: activeSession.inicioEn,
      preguntas: questionRows.map((q) => ({
        id: q.id,
        orden: q.orden,
        enunciado: q.enunciado,
        opciones: optionsByQuestion.get(q.id) ?? [],
        opcionSeleccionadaId: answerByQuestion.get(q.id) ?? null,
      })),
    },
  };
}

/**
 * Autosaves or clears a single question response for an active student attempt.
 * Correctness is evaluated strictly server-side without revealing it to the client.
 */
export async function saveEvaluationAnswer(
  db: Db,
  actor: ActorContext,
  params: {
    sesionId: string;
    preguntaId: string;
    opcionId: string | null;
  },
): Promise<SaveAnswerResult> {
  assertAuthorizedActor(actor);

  const [session] = await db
    .select()
    .from(sesionesEvaluacion)
    .where(
      and(
        eq(sesionesEvaluacion.id, params.sesionId),
        eq(sesionesEvaluacion.perfilId, actor.perfilId),
      ),
    )
    .limit(1);

  if (!session) {
    return { status: "session_not_found" };
  }

  if (session.estado !== "en_curso") {
    return { status: "session_not_active", estado: session.estado };
  }

  const [question] = await db
    .select({ id: preguntas.id })
    .from(preguntas)
    .where(
      and(
        eq(preguntas.id, params.preguntaId),
        eq(preguntas.evaluacionId, session.evaluacionId),
      ),
    )
    .limit(1);

  if (!question) {
    return { status: "invalid_question_or_option" };
  }

  if (params.opcionId === null) {
    await db
      .delete(respuestasEvaluacion)
      .where(
        and(
          eq(respuestasEvaluacion.sesionId, session.id),
          eq(respuestasEvaluacion.preguntaId, question.id),
        ),
      );
    return { status: "saved", preguntaId: question.id, opcionId: null };
  }

  const [option] = await db
    .select({
      id: opcionesRespuesta.id,
      esCorrecta: opcionesRespuesta.esCorrecta,
    })
    .from(opcionesRespuesta)
    .where(
      and(
        eq(opcionesRespuesta.id, params.opcionId),
        eq(opcionesRespuesta.preguntaId, question.id),
      ),
    )
    .limit(1);

  if (!option) {
    return { status: "invalid_question_or_option" };
  }

  await db
    .insert(respuestasEvaluacion)
    .values({
      sesionId: session.id,
      preguntaId: question.id,
      opcionId: option.id,
      esCorrecta: option.esCorrecta,
    })
    .onConflictDoUpdate({
      target: [respuestasEvaluacion.sesionId, respuestasEvaluacion.preguntaId],
      set: {
        opcionId: option.id,
        esCorrecta: option.esCorrecta,
        respondidoEn: new Date(),
      },
    });

  return { status: "saved", preguntaId: question.id, opcionId: option.id };
}

async function buildCompletedReview(
  db: Db,
  session: typeof sesionesEvaluacion.$inferSelect,
): Promise<CompletedEvaluationReview> {
  const [[evRow], [studentRow]] = await Promise.all([
    db
      .select({
        ev: evaluaciones,
        bloqueSlug: bloques.slug,
        bloqueTitulo: bloques.tituloVisible,
        temaBloqueId: temas.bloqueId,
      })
      .from(evaluaciones)
      .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
      .leftJoin(subtemas, eq(subtemas.id, evaluaciones.subtemaId))
      .leftJoin(temas, eq(temas.id, subtemas.temaId))
      .where(eq(evaluaciones.id, session.evaluacionId))
      .limit(1),
    db
      .select({
        perfilId: perfiles.id,
        nombre: perfiles.nombre,
        email: perfiles.email,
        cuerpoOposicion: perfiles.cuerpoOposicion,
      })
      .from(perfiles)
      .where(eq(perfiles.id, session.perfilId))
      .limit(1),
  ]);

  const ev = evRow?.ev;
  if (!ev) {
    throw new Error("Evaluation not found for completed session");
  }

  let bloqueSlug = evRow.bloqueSlug;
  let bloqueTitulo = evRow.bloqueTitulo;
  if (!bloqueSlug && evRow.temaBloqueId) {
    const [tb] = await db
      .select({ slug: bloques.slug, tituloVisible: bloques.tituloVisible })
      .from(bloques)
      .where(eq(bloques.id, evRow.temaBloqueId))
      .limit(1);
    bloqueSlug = tb?.slug ?? null;
    bloqueTitulo = tb?.tituloVisible ?? null;
  }

  const modalidad = resolveModalidadExamen({
    tipo: ev.tipo,
    bloqueSlug,
    bloqueTitulo,
    evaluacionSlug: ev.slug,
  });
  const cuerpo: CuerpoOposicion =
    studentRow?.cuerpoOposicion ?? DEFAULT_CUERPO_OPOSICION;

  const questionRows = await db
    .select()
    .from(preguntas)
    .where(eq(preguntas.evaluacionId, ev.id))
    .orderBy(asc(preguntas.orden));

  const questionIds = questionRows.map((q) => q.id);
  const [optionRows, answerRows] = await Promise.all([
    questionIds.length > 0
      ? db
          .select()
          .from(opcionesRespuesta)
          .where(inArray(opcionesRespuesta.preguntaId, questionIds))
          .orderBy(asc(opcionesRespuesta.orden))
      : Promise.resolve([]),
    db
      .select()
      .from(respuestasEvaluacion)
      .where(eq(respuestasEvaluacion.sesionId, session.id)),
  ]);

  const answerByQuestion = new Map(answerRows.map((a) => [a.preguntaId, a]));
  const optionsByQuestion = new Map<
    string,
    Array<{ id: string; orden: number; texto: string; esCorrecta: boolean }>
  >();

  for (const opt of optionRows) {
    const list = optionsByQuestion.get(opt.preguntaId) ?? [];
    list.push({
      id: opt.id,
      orden: opt.orden,
      texto: opt.texto,
      esCorrecta: opt.esCorrecta,
    });
    optionsByQuestion.set(opt.preguntaId, list);
  }

  const reviewedQuestions: ReviewedQuestionItem[] = questionRows.map((q) => {
    const opts = optionsByQuestion.get(q.id) ?? [];
    const correctOpt = opts.find((o) => o.esCorrecta) ?? null;
    const answer = answerByQuestion.get(q.id) ?? null;

    return {
      id: q.id,
      orden: q.orden,
      enunciado: q.enunciado,
      explicacion: q.explicacion,
      referenciaLegal: q.referenciaLegal,
      opcionSeleccionadaId: answer?.opcionId ?? null,
      opcionCorrectaId: correctOpt?.id ?? null,
      esCorrecta: answer ? answer.esCorrecta : null,
      opciones: opts,
    };
  });

  const puntuacion = calculateEvaluationScore({
    totalPreguntas: questionRows.length,
    aciertos: session.aciertos,
    fallos: session.fallos,
    cuerpo,
    modalidad,
  });

  return {
    sesionId: session.id,
    alumno: studentRow ?? undefined,
    evaluacion: {
      id: ev.id,
      slug: ev.slug,
      tipo: ev.tipo,
      tituloVisible: ev.tituloVisible,
      enunciadoCompartido: ev.enunciadoCompartido,
      esCasoPractico: ev.tipo === "caso_practico",
    },
    inicioEn: session.inicioEn,
    finEn: session.finEn ?? new Date(),
    puntuacion,
    preguntas: reviewedQuestions,
  };
}

/**
 * Transactionally grades and closes an evaluation attempt, returning full
 * normative feedback and official score. Idempotent if already completed.
 */
export async function finalizeEvaluationSession(
  db: Db,
  actor: ActorContext,
  params: { sesionId: string; now?: Date },
): Promise<FinalizeEvaluationResult> {
  assertAuthorizedActor(actor);
  const now = params.now ?? new Date();

  const finalizedSession = await db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(sesionesEvaluacion)
      .where(
        and(
          eq(sesionesEvaluacion.id, params.sesionId),
          eq(sesionesEvaluacion.perfilId, actor.perfilId),
        ),
      )
      .limit(1);

    if (!session) {
      return { status: "session_not_found" as const };
    }

    if (session.estado === "congelada") {
      return { status: "session_frozen" as const };
    }

    if (session.estado === "completada") {
      return { status: "completed" as const, session };
    }

    const [questionRows, answerRows] = await Promise.all([
      tx
        .select({ id: preguntas.id })
        .from(preguntas)
        .where(eq(preguntas.evaluacionId, session.evaluacionId)),
      tx
        .select({
          opcionId: respuestasEvaluacion.opcionId,
          esCorrecta: respuestasEvaluacion.esCorrecta,
        })
        .from(respuestasEvaluacion)
        .where(eq(respuestasEvaluacion.sesionId, session.id)),
    ]);

    let aciertos = 0;
    let fallos = 0;
    for (const ans of answerRows) {
      if (ans.opcionId === null) {
        continue;
      }
      if (ans.esCorrecta) {
        aciertos += 1;
      } else {
        fallos += 1;
      }
    }

    const blancas = Math.max(0, questionRows.length - aciertos - fallos);

    const [updated] = await tx
      .update(sesionesEvaluacion)
      .set({
        estado: "completada",
        aciertos,
        fallos,
        blancas,
        finEn: now,
      })
      .where(eq(sesionesEvaluacion.id, session.id))
      .returning();

    if (!updated) {
      throw new Error("Failed to finalize evaluation session");
    }

    return { status: "completed" as const, session: updated };
  });

  if (finalizedSession.status !== "completed") {
    return finalizedSession;
  }

  const review = await buildCompletedReview(db, finalizedSession.session);
  return { status: "completed", review };
}

/**
 * Retrieves the post-submission review for a completed attempt.
 * Students can only inspect their own completed attempts.
 */
export async function getCompletedEvaluationReview(
  db: Db,
  actor: ActorContext,
  sesionId: string,
): Promise<CompletedEvaluationReview | null> {
  assertAuthorizedActor(actor);

  const condition =
    actor.rol === "profesor"
      ? and(
          eq(sesionesEvaluacion.id, sesionId),
          eq(sesionesEvaluacion.estado, "completada"),
        )
      : and(
          eq(sesionesEvaluacion.id, sesionId),
          eq(sesionesEvaluacion.perfilId, actor.perfilId),
          eq(sesionesEvaluacion.estado, "completada"),
        );

  const [session] = await db
    .select()
    .from(sesionesEvaluacion)
    .where(condition)
    .limit(1);

  if (!session) {
    return null;
  }

  return buildCompletedReview(db, session);
}

/**
 * Lists the authenticated actor's own attempts for a specific evaluation,
 * newest first. Enforces calendar visibility and course enrollment for students.
 */
export async function listOwnEvaluationAttempts(
  db: Db,
  actor: ActorContext,
  evaluacionId: string,
  now: Date = new Date(),
): Promise<OwnEvaluationAttemptSummary[] | null> {
  assertAuthorizedActor(actor);

  const [ev] = await db
    .select({
      id: evaluaciones.id,
      slug: evaluaciones.slug,
      tipo: evaluaciones.tipo,
      bloqueId: evaluaciones.bloqueId,
      bloqueSlug: bloques.slug,
      bloqueTitulo: bloques.tituloVisible,
      temaBloqueId: temas.bloqueId,
      estadoVisibilidad: evaluaciones.estadoVisibilidad,
      fechaPublicacion: evaluaciones.fechaPublicacion,
    })
    .from(evaluaciones)
    .leftJoin(bloques, eq(bloques.id, evaluaciones.bloqueId))
    .leftJoin(subtemas, eq(subtemas.id, evaluaciones.subtemaId))
    .leftJoin(temas, eq(temas.id, subtemas.temaId))
    .where(eq(evaluaciones.id, evaluacionId))
    .limit(1);

  if (!ev) {
    return null;
  }

  if (actor.rol === "alumno") {
    if (evaluateCalendarState(ev, now) === "oculto") {
      return null;
    }
    if (ev.bloqueId) {
      const allowed = await canStudentAccessBloque(
        db,
        actor.perfilId,
        ev.bloqueId,
      );
      if (!allowed) {
        return null;
      }
    }
  }

  const [[questionCountRow], sessionRows, [actorProfile], temaBloqueRow] =
    await Promise.all([
      db
        .select({ total: count() })
        .from(preguntas)
        .where(eq(preguntas.evaluacionId, ev.id)),
      db
        .select()
        .from(sesionesEvaluacion)
        .where(
          and(
            eq(sesionesEvaluacion.perfilId, actor.perfilId),
            eq(sesionesEvaluacion.evaluacionId, ev.id),
          ),
        )
        .orderBy(desc(sesionesEvaluacion.inicioEn)),
      db
        .select({ cuerpoOposicion: perfiles.cuerpoOposicion })
        .from(perfiles)
        .where(eq(perfiles.id, actor.perfilId))
        .limit(1),
      !ev.bloqueSlug && ev.temaBloqueId
        ? db
            .select({ slug: bloques.slug, tituloVisible: bloques.tituloVisible })
            .from(bloques)
            .where(eq(bloques.id, ev.temaBloqueId))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : Promise.resolve(null),
    ]);

  const totalPreguntas = Number(questionCountRow?.total ?? 0);
  const actorCuerpo: CuerpoOposicion =
    actorProfile?.cuerpoOposicion ?? DEFAULT_CUERPO_OPOSICION;
  const modalidad = resolveModalidadExamen({
    tipo: ev.tipo,
    bloqueSlug: ev.bloqueSlug ?? temaBloqueRow?.slug,
    bloqueTitulo: ev.bloqueTitulo ?? temaBloqueRow?.tituloVisible,
    evaluacionSlug: ev.slug,
  });

  return sessionRows.map((session) => {
    const score =
      session.estado === "completada"
        ? calculateEvaluationScore({
            totalPreguntas,
            aciertos: session.aciertos,
            fallos: session.fallos,
            cuerpo: actorCuerpo,
            modalidad,
          })
        : null;

    return {
      id: session.id,
      estado: session.estado,
      aciertos: session.aciertos,
      fallos: session.fallos,
      blancas: session.blancas,
      totalPreguntas,
      notaSobre10: score ? score.notaSobre10 : null,
      puntuacionOficial: score ? score.puntuacionOficial : null,
      puntuacionMaxima: score ? score.puntuacionMaxima : null,
      porcentajeAciertos: score ? score.porcentajeAciertos : null,
      inicioEn: session.inicioEn,
      finEn: session.finEn,
    };
  });
}
