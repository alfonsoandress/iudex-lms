import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { perfiles, sesionesEstudio } from "@/db/schema/identity";
import { mensajesTutoria } from "@/db/schema/operations";

type Db = DatabaseConnection["db"];

export const TUTORING_PG_CHANNEL = "iudex_tutoria";
export const ONLINE_PRESENCE_WINDOW_MS = 3 * 60 * 1000;
export const MAX_MESSAGE_LENGTH = 2000;

export interface TutoringMessageDto {
  id: string;
  alumnoId: string;
  emisorId: string;
  receptorId: string;
  emisorNombre: string;
  emisorRol: "alumno" | "profesor";
  cuerpo: string;
  leidoEn: Date | null;
  creadoEn: Date;
}

export interface TeacherConversationSummary {
  alumnoId: string;
  nombre: string;
  email: string;
  online: boolean;
  ultimoLatidoEn: Date | null;
  noLeidos: number;
  ultimoMensaje: {
    cuerpo: string;
    creadoEn: Date;
    emisorId: string;
  } | null;
}

export interface TutoringNotifyPayload {
  type: "new_message";
  messageId: string;
  alumnoId: string;
  emisorId: string;
  receptorId: string;
  creadoEn: string;
}

export type SendMessageResult =
  | { status: "invalid_body" }
  | { status: "recipient_not_found" }
  | { status: "sent"; message: TutoringMessageDto };

/**
 * Lists all student conversations for the teacher inbox with live online/offline
 * presence derived from active desktop heartbeats (< 3 min) and unread counts.
 */
export async function listTeacherConversations(
  db: Db,
  actor: ActorContext,
  now: Date = new Date(),
): Promise<TeacherConversationSummary[]> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required to list all tutoring conversations");
  }

  const [students, activeSessions, allMessages] = await Promise.all([
    db
      .select({
        id: perfiles.id,
        nombre: perfiles.nombre,
        email: perfiles.email,
      })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "alumno"), eq(perfiles.activo, true)))
      .orderBy(asc(perfiles.nombre)),
    db
      .select({
        perfilId: sesionesEstudio.perfilId,
        ultimoLatidoEn: sesionesEstudio.ultimoLatidoEn,
      })
      .from(sesionesEstudio)
      .where(eq(sesionesEstudio.estado, "activa"))
      .orderBy(desc(sesionesEstudio.ultimoLatidoEn)),
    db
      .select({
        alumnoId: mensajesTutoria.alumnoId,
        emisorId: mensajesTutoria.emisorId,
        receptorId: mensajesTutoria.receptorId,
        cuerpo: mensajesTutoria.cuerpo,
        leidoEn: mensajesTutoria.leidoEn,
        creadoEn: mensajesTutoria.creadoEn,
      })
      .from(mensajesTutoria)
      .orderBy(desc(mensajesTutoria.creadoEn)),
  ]);

  const latestHeartbeatByStudent = new Map<string, Date>();
  for (const s of activeSessions) {
    if (!latestHeartbeatByStudent.has(s.perfilId)) {
      latestHeartbeatByStudent.set(s.perfilId, s.ultimoLatidoEn);
    }
  }

  const unreadByStudent = new Map<string, number>();
  const latestMessageByStudent = new Map<
    string,
    { cuerpo: string; creadoEn: Date; emisorId: string }
  >();

  for (const msg of allMessages) {
    if (!latestMessageByStudent.has(msg.alumnoId)) {
      latestMessageByStudent.set(msg.alumnoId, {
        cuerpo: msg.cuerpo,
        creadoEn: msg.creadoEn,
        emisorId: msg.emisorId,
      });
    }
    if (msg.emisorId === msg.alumnoId && msg.leidoEn === null) {
      unreadByStudent.set(
        msg.alumnoId,
        (unreadByStudent.get(msg.alumnoId) ?? 0) + 1,
      );
    }
  }

  const cutoffMs = now.getTime() - ONLINE_PRESENCE_WINDOW_MS;

  const summaries: TeacherConversationSummary[] = students.map((student) => {
    const lastHeartbeat = latestHeartbeatByStudent.get(student.id) ?? null;
    const online =
      lastHeartbeat !== null && lastHeartbeat.getTime() >= cutoffMs;

    return {
      alumnoId: student.id,
      nombre: student.nombre,
      email: student.email,
      online,
      ultimoLatidoEn: lastHeartbeat,
      noLeidos: unreadByStudent.get(student.id) ?? 0,
      ultimoMensaje: latestMessageByStudent.get(student.id) ?? null,
    };
  });

  return summaries.sort((a, b) => {
    if (b.noLeidos !== a.noLeidos) return b.noLeidos - a.noLeidos;
    const timeA = a.ultimoMensaje?.creadoEn.getTime() ?? 0;
    const timeB = b.ultimoMensaje?.creadoEn.getTime() ?? 0;
    if (timeB !== timeA) return timeB - timeA;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.nombre.localeCompare(b.nombre, "es");
  });
}

/**
 * Lists chronological messages for a single asymmetric tutoring thread.
 * Students are strictly pinned to their own thread regardless of input params.
 */
export async function listThreadMessages(
  db: Db,
  actor: ActorContext,
  params: { alumnoId?: string; limit?: number } = {},
): Promise<TutoringMessageDto[]> {
  assertAuthorizedActor(actor);

  const targetAlumnoId =
    actor.rol === "alumno" ? actor.perfilId : params.alumnoId;

  if (!targetAlumnoId) {
    return [];
  }

  const safeLimit = Math.min(200, Math.max(1, params.limit ?? 100));

  const rows = await db
    .select({
      id: mensajesTutoria.id,
      alumnoId: mensajesTutoria.alumnoId,
      emisorId: mensajesTutoria.emisorId,
      receptorId: mensajesTutoria.receptorId,
      emisorNombre: perfiles.nombre,
      emisorRol: perfiles.rol,
      cuerpo: mensajesTutoria.cuerpo,
      leidoEn: mensajesTutoria.leidoEn,
      creadoEn: mensajesTutoria.creadoEn,
    })
    .from(mensajesTutoria)
    .innerJoin(perfiles, eq(perfiles.id, mensajesTutoria.emisorId))
    .where(eq(mensajesTutoria.alumnoId, targetAlumnoId))
    .orderBy(desc(mensajesTutoria.creadoEn), desc(mensajesTutoria.id))
    .limit(safeLimit);

  return rows.reverse();
}

/**
 * Inserts a new asymmetric tutoring message and broadcasts a compact PostgreSQL
 * NOTIFY event on channel 'iudex_tutoria' for real-time SSE listeners.
 */
export async function sendTutoringMessage(
  db: Db,
  actor: ActorContext,
  params: { alumnoId?: string; cuerpo: string },
): Promise<SendMessageResult> {
  assertAuthorizedActor(actor);

  const cuerpo = params.cuerpo.trim();
  if (cuerpo.length === 0 || cuerpo.length > MAX_MESSAGE_LENGTH) {
    return { status: "invalid_body" };
  }

  let targetAlumnoId: string;
  let receptorId: string;

  if (actor.rol === "alumno") {
    targetAlumnoId = actor.perfilId;
    const [teacher] = await db
      .select({ id: perfiles.id })
      .from(perfiles)
      .where(and(eq(perfiles.rol, "profesor"), eq(perfiles.activo, true)))
      .orderBy(asc(perfiles.creadoEn))
      .limit(1);

    if (!teacher) {
      return { status: "recipient_not_found" };
    }
    receptorId = teacher.id;
  } else {
    if (!params.alumnoId) {
      return { status: "recipient_not_found" };
    }
    const [student] = await db
      .select({ id: perfiles.id })
      .from(perfiles)
      .where(
        and(
          eq(perfiles.id, params.alumnoId),
          eq(perfiles.rol, "alumno"),
          eq(perfiles.activo, true),
        ),
      )
      .limit(1);

    if (!student) {
      return { status: "recipient_not_found" };
    }
    targetAlumnoId = student.id;
    receptorId = student.id;
  }

  const [sender] = await db
    .select({ nombre: perfiles.nombre, rol: perfiles.rol })
    .from(perfiles)
    .where(eq(perfiles.id, actor.perfilId))
    .limit(1);

  if (!sender) {
    return { status: "recipient_not_found" };
  }

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(mensajesTutoria)
      .values({
        alumnoId: targetAlumnoId,
        emisorId: actor.perfilId,
        receptorId,
        cuerpo,
      })
      .returning();

    if (!inserted) {
      throw new Error("Failed to insert tutoring message");
    }

    const notifyPayload: TutoringNotifyPayload = {
      type: "new_message",
      messageId: inserted.id,
      alumnoId: inserted.alumnoId,
      emisorId: inserted.emisorId,
      receptorId: inserted.receptorId,
      creadoEn: inserted.creadoEn.toISOString(),
    };

    await tx.execute(
      sql`SELECT pg_notify(${TUTORING_PG_CHANNEL}, ${JSON.stringify(notifyPayload)})`,
    );

    return inserted;
  });

  return {
    status: "sent",
    message: {
      id: created.id,
      alumnoId: created.alumnoId,
      emisorId: created.emisorId,
      receptorId: created.receptorId,
      emisorNombre: sender.nombre,
      emisorRol: sender.rol,
      cuerpo: created.cuerpo,
      leidoEn: created.leidoEn,
      creadoEn: created.creadoEn,
    },
  };
}

/**
 * Marks all unread messages addressed to the authenticated actor within a
 * tutoring thread as read.
 */
export async function markThreadAsRead(
  db: Db,
  actor: ActorContext,
  params: { alumnoId?: string; now?: Date } = {},
): Promise<{ updatedCount: number }> {
  assertAuthorizedActor(actor);

  const targetAlumnoId =
    actor.rol === "alumno" ? actor.perfilId : params.alumnoId;
  if (!targetAlumnoId) {
    return { updatedCount: 0 };
  }

  const now = params.now ?? new Date();
  const recipientCondition =
    actor.rol === "profesor"
      ? eq(mensajesTutoria.emisorId, targetAlumnoId)
      : eq(mensajesTutoria.receptorId, actor.perfilId);

  const updated = await db
    .update(mensajesTutoria)
    .set({ leidoEn: now })
    .where(
      and(
        eq(mensajesTutoria.alumnoId, targetAlumnoId),
        recipientCondition,
        isNull(mensajesTutoria.leidoEn),
      ),
    )
    .returning({ id: mensajesTutoria.id });

  return { updatedCount: updated.length };
}
