import { NextResponse, type NextRequest } from "next/server";
import { getAuthorizedMaterialForDelivery } from "@/db/repositories/materials";
import { getDb } from "@/db/singleton";
import { getServerEnv } from "@/lib/env/server";
import {
  buildAccelRedirectHeaders,
  InvalidMediaPathError,
} from "@/lib/media/accel-redirect";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";

/**
 * Authorizes a PDF/esquema material against calendar rules and delegates binary
 * delivery directly to Nginx via X-Accel-Redirect (zero RAM buffering in Node.js).
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const db = getDb();
  const material = await getAuthorizedMaterialForDelivery(db, auth.actor, id);

  if (!material || (material.tipo !== "pdf" && material.tipo !== "esquema")) {
    return NextResponse.json(
      { error: "not_found_or_forbidden" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const accelHeaders = buildAccelRedirectHeaders({
      internalPrefix: "/_internal/media",
      storageKey: material.claveAlmacenamiento,
      contentType: "application/pdf",
      disposition: { mode: "inline", filename: material.nombreDescarga },
    });

    const { SECURITY_HASH_SALT } = getServerEnv();
    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "material_pdf_accessed",
      recurso: `/api/aula/materiales/${material.id}/archivo`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: SECURITY_HASH_SALT,
      metadatos: { materialId: material.id, tipo: material.tipo },
    });

    return new NextResponse(null, { status: 200, headers: accelHeaders });
  } catch (error: unknown) {
    if (error instanceof InvalidMediaPathError) {
      return NextResponse.json(
        { error: "invalid_media_path" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
