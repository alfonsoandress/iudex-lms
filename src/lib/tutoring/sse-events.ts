import type { ActorContext } from "@/db/repositories/types";
import type { TutoringNotifyPayload } from "./tutoring-service";

export const SSE_KEEP_ALIVE_INTERVAL_MS = 25_000;
export const SSE_CLIENT_RETRY_MS = 5_000;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates an untrusted PostgreSQL NOTIFY payload before it reaches any subscriber.
 */
export function parseTutoringNotifyPayload(
  raw: string | undefined,
): TutoringNotifyPayload | null {
  if (!raw) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) {
    return null;
  }

  const candidate = parsed as Record<string, unknown>;
  const idFields = ["messageId", "alumnoId", "emisorId", "receptorId"] as const;
  const idsAreValid = idFields.every(
    (field) =>
      typeof candidate[field] === "string" &&
      UUID_RE.test(candidate[field] as string),
  );

  if (
    candidate.type !== "new_message" ||
    !idsAreValid ||
    typeof candidate.creadoEn !== "string"
  ) {
    return null;
  }

  return {
    type: "new_message",
    messageId: candidate.messageId as string,
    alumnoId: candidate.alumnoId as string,
    emisorId: candidate.emisorId as string,
    receptorId: candidate.receptorId as string,
    creadoEn: candidate.creadoEn,
  };
}

/**
 * Decides whether a tutoring event may be delivered to a connected actor.
 * Students only receive events from their own thread; teachers share one inbox.
 */
export function canReceiveTutoringEvent(
  actor: Pick<ActorContext, "perfilId" | "rol">,
  payload: TutoringNotifyPayload,
): boolean {
  if (actor.rol === "profesor") {
    return true;
  }
  return payload.alumnoId === actor.perfilId;
}

function stripLineBreaks(value: string): string {
  return value.replace(/[\r\n]/g, "");
}

/**
 * Serializes a named Server-Sent Event frame following the WHATWG EventSource format.
 */
export function formatSseEvent(
  event: string,
  data: unknown,
  id?: string,
): string {
  const lines: string[] = [];
  if (id) {
    lines.push(`id: ${stripLineBreaks(id)}`);
  }
  lines.push(`event: ${stripLineBreaks(event)}`);
  lines.push(`data: ${JSON.stringify(data)}`);
  return `${lines.join("\n")}\n\n`;
}

/**
 * Serializes an SSE comment frame, ignored by EventSource but keeps proxies from timing out.
 */
export function formatSseComment(comment: string): string {
  return `: ${stripLineBreaks(comment)}\n\n`;
}
