import { and, count, eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import { assertAuthorizedActor, type ActorContext } from "@/db/repositories/types";
import { sesionesEvaluacion } from "@/db/schema/evaluation";
import { eventosAuditoria } from "@/db/schema/identity";
import { recordAuditEvent } from "@/lib/security/audit-service";

type Db = DatabaseConnection["db"];

export type IntegrityIncidentType =
  | "tab_hidden"
  | "window_blur"
  | "clipboard_attempt"
  | "context_menu_attempt";

export const DEFAULT_FREEZE_THRESHOLD = 5;

export type RecordIntegrityIncidentResult =
  | { status: "session_not_found" }
  | { status: "session_not_active"; estado: "completada" | "congelada" }
  | { status: "recorded"; totalIncidents: number; frozen: boolean };

/**
 * Records a passive integrity signal for an active evaluation attempt in the
 * audit log and freezes the attempt if repeated incidents exceed the threshold.
 */
export async function recordIntegrityIncident(
  db: Db,
  actor: ActorContext,
  params: {
    sesionId: string;
    tipo: IntegrityIncidentType;
    rawIp: string;
    rawUserAgent: string;
    hashSalt: string;
    freezeThreshold?: number;
  },
): Promise<RecordIntegrityIncidentResult> {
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

  const resourcePath = `/api/aula/intentos/${session.id}/incidencias`;

  await recordAuditEvent(db, {
    perfilId: actor.perfilId,
    tipoEvento: "evaluation_integrity_incident",
    recurso: resourcePath,
    rawIp: params.rawIp,
    rawUserAgent: params.rawUserAgent,
    hashSalt: params.hashSalt,
    metadatos: {
      sesionId: session.id,
      evaluacionId: session.evaluacionId,
      tipoIncidencia: params.tipo,
    },
  });

  const [countRow] = await db
    .select({ value: count() })
    .from(eventosAuditoria)
    .where(
      and(
        eq(eventosAuditoria.perfilId, actor.perfilId),
        eq(eventosAuditoria.tipoEvento, "evaluation_integrity_incident"),
        eq(eventosAuditoria.recurso, resourcePath),
      ),
    );

  const totalIncidents = Number(countRow?.value ?? 1);
  const threshold = params.freezeThreshold ?? DEFAULT_FREEZE_THRESHOLD;
  let frozen = false;

  if (totalIncidents >= threshold) {
    await db
      .update(sesionesEvaluacion)
      .set({
        estado: "congelada",
        motivoCongelacion: `Superado el límite de incidencias de foco/pestaña (${totalIncidents}/${threshold}, último evento: ${params.tipo}).`,
      })
      .where(eq(sesionesEvaluacion.id, session.id));
    frozen = true;
  }

  return { status: "recorded", totalIncidents, frozen };
}
