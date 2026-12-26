import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import {
  approveAndStampPdfRequest,
  listTeacherPdfRequests,
  rejectPdfRequest,
} from "@/lib/pdf/watermark-engine";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const ActionSchema = z.discriminatedUnion("accion", [
  z.object({
    accion: z.literal("aprobar"),
    solicitudId: z.string().uuid(),
  }),
  z.object({
    accion: z.literal("rechazar"),
    solicitudId: z.string().uuid(),
    motivo: z.string().trim().max(300).optional().nullable(),
  }),
]);

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const solicitudes = await listTeacherPdfRequests(getDb(), auth.actor);
  return NextResponse.json(
    { solicitudes },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;
  if (auth.actor.rol !== "profesor") {
    return NextResponse.json(
      { error: "teacher_role_required" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    !isTrustedMutationOrigin({
      originHeader: request.headers.get("origin"),
      allowedAppUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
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

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_action_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const env = getServerEnv();

  if (parsed.data.accion === "rechazar") {
    const res = await rejectPdfRequest(db, auth.actor, {
      solicitudId: parsed.data.solicitudId,
      motivo: parsed.data.motivo ?? null,
    });
    if (!res.updated) {
      return NextResponse.json(
        { error: "not_found_or_processed" },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "pdf_copy_rejected",
      recurso: `/api/profesor/solicitudes-pdf/${parsed.data.solicitudId}`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: { solicitudId: parsed.data.solicitudId },
    });
    return NextResponse.json(
      { ok: true, estado: "rechazada" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await approveAndStampPdfRequest(db, auth.actor, {
    solicitudId: parsed.data.solicitudId,
    mediaRootPath: env.MEDIA_ROOT_PATH,
    pdfTmpPath: env.PDF_TMP_PATH,
  });

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "source_missing") {
    return NextResponse.json(
      { error: "source_pdf_missing_on_disk" },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "already_processed") {
    return NextResponse.json(
      { error: "already_processed", estado: result.estado },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento: "pdf_copy_approved_and_stamped",
    recurso: `/api/profesor/solicitudes-pdf/${parsed.data.solicitudId}`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: env.SECURITY_HASH_SALT,
    metadatos: {
      solicitudId: parsed.data.solicitudId,
      entregaId: result.entregaId,
    },
  });

  return NextResponse.json(
    { ok: true, estado: "lista", entregaId: result.entregaId },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
