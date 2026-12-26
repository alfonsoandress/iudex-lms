import { eq } from "drizzle-orm";
import type { DatabaseConnection } from "@/db/client";
import {
  consentimientosPrivacidad,
  eventosAuditoria,
  perfiles,
} from "@/db/schema/identity";
import { sha256Hex } from "@/lib/auth/crypto";
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  PRIVACY_PURPOSE,
} from "./constants";

type Db = DatabaseConnection["db"];

export { CURRENT_PRIVACY_POLICY_VERSION, PRIVACY_PURPOSE };

export interface AcceptPrivacyInput {
  perfilId: string;
  ipHash: string;
  uaHash: string;
  version?: string;
  now?: Date;
}

export interface AcceptPrivacyResult {
  accepted: true;
  version: string;
}

/**
 * Atomically records explicit RGPD consent in consentimientos_privacidad,
 * unlocks perfiles.politica_aceptada, and writes a minimized audit record.
 */
export async function acceptPrivacyPolicy(
  db: Db,
  input: AcceptPrivacyInput,
): Promise<AcceptPrivacyResult> {
  const version = input.version ?? CURRENT_PRIVACY_POLICY_VERSION;
  const now = input.now ?? new Date();
  const evidenceHash = sha256Hex(
    `${input.perfilId}|${version}|${input.ipHash}|${input.uaHash}|${now.toISOString()}`,
  );

  await db.transaction(async (tx) => {
    await tx
      .insert(consentimientosPrivacidad)
      .values({
        perfilId: input.perfilId,
        versionPolitica: version,
        finalidad: PRIVACY_PURPOSE,
        huellaEvidencia: `sha256:${evidenceHash}`,
        aceptadoEn: now,
      })
      .onConflictDoNothing({
        target: [
          consentimientosPrivacidad.perfilId,
          consentimientosPrivacidad.versionPolitica,
        ],
      });

    await tx
      .update(perfiles)
      .set({
        politicaAceptada: true,
        politicaVersionAceptada: version,
        actualizadoEn: now,
      })
      .where(eq(perfiles.id, input.perfilId));

    await tx.insert(eventosAuditoria).values({
      perfilId: input.perfilId,
      tipoEvento: "rgpd_consent_accepted",
      recurso: "/api/privacidad/aceptar",
      ipHash: input.ipHash,
      uaHash: input.uaHash,
      metadatos: { version },
      creadoEn: now,
    });
  });

  return { accepted: true, version };
}
