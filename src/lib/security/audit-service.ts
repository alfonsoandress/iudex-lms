import type { DatabaseConnection } from "@/db/client";
import { eventosAuditoria } from "@/db/schema/identity";
import { hmacSha256Hex } from "@/lib/auth/crypto";

type Db = DatabaseConnection["db"];

const SENSITIVE_KEY_RE =
  /(password|secret|token|cookie|authorization|rawip|useragent|apikey)/i;

/**
 * Strips sensitive keys recursively before storing audit metadata in PostgreSQL.
 */
export function redactSensitiveMetadata(
  input: Record<string, unknown> | undefined,
): Record<string, unknown> | null {
  if (!input) {
    return null;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      sanitized[key] = "[REDACTED]";
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      sanitized[key] = redactSensitiveMetadata(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export interface AuditEventInput {
  perfilId?: string | null;
  tipoEvento: string;
  recurso?: string | null;
  rawIp?: string | null;
  rawUserAgent?: string | null;
  hashSalt: string;
  metadatos?: Record<string, unknown>;
  now?: Date;
}

/**
 * Persists a minimized security audit event with salted IP/UA hashes and redacted metadata.
 */
export async function recordAuditEvent(
  db: Db,
  input: AuditEventInput,
): Promise<string> {
  const ipHash = input.rawIp
    ? hmacSha256Hex(input.rawIp, input.hashSalt)
    : null;
  const uaHash = input.rawUserAgent
    ? hmacSha256Hex(input.rawUserAgent, input.hashSalt)
    : null;

  const [created] = await db
    .insert(eventosAuditoria)
    .values({
      perfilId: input.perfilId ?? null,
      tipoEvento: input.tipoEvento,
      recurso: input.recurso ?? null,
      ipHash,
      uaHash,
      metadatos: redactSensitiveMetadata(input.metadatos),
      creadoEn: input.now ?? new Date(),
    })
    .returning({ id: eventosAuditoria.id });

  return created!.id;
}
