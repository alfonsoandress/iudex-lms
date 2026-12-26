import { NextResponse, type NextRequest } from "next/server";
import { getAuthorizedMaterialForDelivery } from "@/db/repositories/materials";
import { getDb } from "@/db/singleton";
import { getServerEnv } from "@/lib/env/server";
import {
  buildAccelRedirectHeaders,
  InvalidMediaPathError,
  resolveHlsAssetKey,
} from "@/lib/media/accel-redirect";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";

/**
 * Authorizes HLS video manifests and segments against calendar rules and delegates
 * streaming directly to Nginx via X-Accel-Redirect with strict anti-traversal validation.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; segment: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const { id, segment } = await context.params;
  const db = getDb();
  const material = await getAuthorizedMaterialForDelivery(db, auth.actor, id);

  if (!material || material.tipo !== "video_hls") {
    return NextResponse.json(
      { error: "not_found_or_forbidden" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const asset = resolveHlsAssetKey(material.claveAlmacenamiento, segment);
    const accelHeaders = buildAccelRedirectHeaders({
      internalPrefix: "/_internal/media",
      storageKey: asset.storageKey,
      contentType: asset.contentType,
    });

    if (asset.isManifest) {
      const { SECURITY_HASH_SALT } = getServerEnv();
      await recordAuditEvent(db, {
        perfilId: auth.actor.perfilId,
        tipoEvento: "material_video_accessed",
        recurso: `/api/aula/materiales/${material.id}/hls/${segment}`,
        rawIp: auth.rawIp,
        rawUserAgent: auth.rawUserAgent,
        hashSalt: SECURITY_HASH_SALT,
        metadatos: { materialId: material.id },
      });
    }

    return new NextResponse(null, { status: 200, headers: accelHeaders });
  } catch (error: unknown) {
    if (error instanceof InvalidMediaPathError) {
      return NextResponse.json(
        { error: "invalid_hls_segment" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
