export const MADRID_TIMEZONE = "Europe/Madrid";

export type VisibilityStatus =
  | "borrador"
  | "programado"
  | "publicado"
  | "bloqueado";

export type CalendarAccessState = "disponible" | "proximo" | "oculto";

const madridDateTimeFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: MADRID_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Formats a UTC Date in Europe/Madrid local wall-clock time (handling CET/CEST).
 */
export function formatMadridDateTime(date: Date): string {
  return madridDateTimeFormatter.format(date);
}

/**
 * Evaluates whether a curriculum item is currently accessible, upcoming, or hidden.
 */
export function evaluateCalendarState(
  item: {
    estadoVisibilidad: VisibilityStatus;
    fechaPublicacion: Date | null;
  },
  now: Date = new Date(),
): CalendarAccessState {
  if (
    item.estadoVisibilidad === "borrador" ||
    item.estadoVisibilidad === "bloqueado"
  ) {
    return "oculto";
  }

  if (item.estadoVisibilidad === "programado") {
    return "proximo";
  }

  if (item.fechaPublicacion === null) {
    return "disponible";
  }

  return item.fechaPublicacion.getTime() <= now.getTime()
    ? "disponible"
    : "proximo";
}
