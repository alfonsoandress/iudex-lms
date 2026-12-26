import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import {
  buildAccelRedirectHeaders,
  InvalidMediaPathError,
} from "@/lib/media/accel-redirect";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { redeemOneTimePdfDownload } from "@/lib/pdf/copy-request-service";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const IdSchema = z.string().uuid();
const RedeemBodySchema = z.object({
  token: z.string().min(1).max(256).optional(),
});

/**
 * Atomically redeems an approved single-use personalized PDF copy and delegates
 * the binary download to Nginx via X-Accel-Redirect using the clean filename.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  if (auth.actor.rol !== "alumno") {
    return NextResponse.json(
      { error: "student_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const env = getServerEnv();
  const publicEnv = getPublicEnv();
  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    })
  ) {
    return NextResponse.json(
      { error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_request_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let rawToken: string | undefined;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      const parsed = RedeemBodySchema.safeParse(await request.json());
      if (!parsed.success) {
        return NextResponse.json(
          { error: "invalid_payload" },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
      rawToken = parsed.data.token;
    } catch {
      return NextResponse.json(
        { error: "invalid_json" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const db = getDb();
  const result = await redeemOneTimePdfDownload(db, auth.actor, {
    solicitudId: id,
    rawToken,
  });

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "invalid_token") {
    return NextResponse.json(
      { error: "invalid_token" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status !== "redeemed") {
    return NextResponse.json(
      { error: result.status },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const accelHeaders = buildAccelRedirectHeaders({
      internalPrefix: "/_internal/tmp-pdf",
      storageKey: result.delivery.rutaTemporal,
      contentType: "application/pdf",
      disposition: {
        mode: "attachment",
        filename: result.delivery.nombreDescarga,
      },
    });

    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "pdf_copy_downloaded",
      recurso: `/api/aula/solicitudes-pdf/${result.delivery.solicitudId}/descarga`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: {
        solicitudId: result.delivery.solicitudId,
        entregaId: result.delivery.entregaId,
      },
    });

    return new NextResponse(null, { status: 200, headers: accelHeaders });
  } catch (error: unknown) {
    if (error instanceof InvalidMediaPathError) {
      return NextResponse.json(
        { error: "invalid_delivery_path" },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw error;
  }
}
