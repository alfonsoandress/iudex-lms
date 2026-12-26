import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import {
  createOrReusePdfCopyRequest,
  listStudentPdfCopyRequests,
} from "@/lib/pdf/copy-request-service";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const CreatePdfRequestSchema = z.object({
  materialId: z.string().uuid(),
});

/**
 * Lists the authenticated student's personalized PDF copy requests.
 */
export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const solicitudes = await listStudentPdfCopyRequests(getDb(), auth.actor);
  return NextResponse.json(
    { solicitudes },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Creates (or idempotently reuses) an active personalized PDF copy request for
 * a currently published PDF or esquema material.
 */
export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_json" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = CreatePdfRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_material_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const result = await createOrReusePdfCopyRequest(
    db,
    auth.actor,
    parsed.data.materialId,
  );

  if (result.status === "material_unavailable") {
    return NextResponse.json(
      { error: "material_unavailable" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "created") {
    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "pdf_copy_requested",
      recurso: `/api/aula/solicitudes-pdf/${result.request.id}`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: {
        solicitudId: result.request.id,
        materialId: result.request.materialId,
      },
    });
  }

  return NextResponse.json(
    {
      solicitud: result.request,
      reused: result.status === "reused",
    },
    {
      status: result.status === "created" ? 201 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
