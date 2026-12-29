import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  AnnouncementValidationError,
  createAnnouncement,
  listAnnouncements,
} from "@/lib/announcements/announcements-service";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const CreateAnnouncementSchema = z.object({
  titulo: z.string().trim().min(2).max(200),
  contenidoHtml: z.string().min(1).max(200_000),
  adjuntoIds: z.array(z.string().uuid()).max(20).optional().default([]),
});

export async function GET() {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const avisos = await listAnnouncements(getDb(), auth.actor);
  return NextResponse.json(
    { avisos },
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

  const parsed = CreateAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_announcement_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const aviso = await createAnnouncement(db, auth.actor, parsed.data);

    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "announcement_published",
      recurso: `/api/avisos/${aviso.id}`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: getServerEnv().SECURITY_HASH_SALT,
      metadatos: {
        avisoId: aviso.id,
        attachmentsCount: aviso.adjuntos.length,
      },
    });

    return NextResponse.json(
      { ok: true, aviso },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof AnnouncementValidationError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw err;
  }
}
