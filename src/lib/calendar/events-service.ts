import { asc, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { perfiles } from "@/db/schema/identity";
import { eventosCalendario } from "@/db/schema/operations";

type Db = DatabaseConnection["db"];

export const CALENDAR_COURSES = [
  "General",
  "Organización Judicial",
  "Procedimiento Judicial",
  "Tramitación Procesal",
  "Auxilio Judicial",
  "Informática",
  "Casos Prácticos",
  "Test Generales",
] as const;

export interface CalendarEventDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  curso: string;
  fechaInicio: Date;
  fechaFin: Date | null;
  enlace: string | null;
  creadoPorNombre: string;
}

/**
 * Validates optional event links (video conferences or internal Aula paths)
 * rejecting javascript: or other unsafe URI schemes.
 */
export function sanitizeEventLink(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/aula/") || trimmed === "/aula") {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Lists all academic calendar events for both students (read-only) and teachers.
 */
export async function listCalendarEvents(
  db: Db,
  actor: ActorContext,
): Promise<CalendarEventDto[]> {
  assertAuthorizedActor(actor);

  const rows = await db
    .select({
      id: eventosCalendario.id,
      titulo: eventosCalendario.titulo,
      descripcion: eventosCalendario.descripcion,
      curso: eventosCalendario.curso,
      fechaInicio: eventosCalendario.fechaInicio,
      fechaFin: eventosCalendario.fechaFin,
      enlace: eventosCalendario.enlace,
      creadoPorNombre: perfiles.nombre,
    })
    .from(eventosCalendario)
    .innerJoin(perfiles, eq(perfiles.id, eventosCalendario.creadoPor))
    .orderBy(asc(eventosCalendario.fechaInicio));

  return rows;
}

/**
 * Creates an academic calendar event. Strictly restricted to the teacher role.
 */
export async function createCalendarEvent(
  db: Db,
  actor: ActorContext,
  input: {
    titulo: string;
    descripcion?: string | null;
    curso: string;
    fechaInicio: Date;
    fechaFin?: Date | null;
    enlace?: string | null;
  },
): Promise<{ id: string }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required to create calendar events");
  }

  const safeLink = input.enlace ? sanitizeEventLink(input.enlace) : null;
  if (input.enlace?.trim() && !safeLink) {
    throw new Error("Invalid event link URL");
  }

  const [created] = await db
    .insert(eventosCalendario)
    .values({
      titulo: input.titulo.trim(),
      descripcion: input.descripcion?.trim() || null,
      curso: input.curso.trim() || "General",
      fechaInicio: input.fechaInicio,
      fechaFin: input.fechaFin ?? null,
      enlace: safeLink,
      creadoPor: actor.perfilId,
    })
    .returning({ id: eventosCalendario.id });

  if (!created) {
    throw new Error("Failed to create calendar event");
  }
  return created;
}

/**
 * Deletes an academic calendar event. Strictly restricted to the teacher role.
 */
export async function deleteCalendarEvent(
  db: Db,
  actor: ActorContext,
  eventId: string,
): Promise<{ deleted: boolean }> {
  assertAuthorizedActor(actor);
  if (actor.rol !== "profesor") {
    throw new Error("Teacher role required to delete calendar events");
  }

  const deleted = await db
    .delete(eventosCalendario)
    .where(eq(eventosCalendario.id, eventId))
    .returning({ id: eventosCalendario.id });

  return { deleted: deleted.length > 0 };
}
