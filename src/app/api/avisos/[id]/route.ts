import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import {
  AnnouncementValidationError,
  deleteAnnouncement,
  getAnnouncementById,
  updateAnnouncement,
} from "@/lib/announcements/announcements-service";
import { deleteAnnouncementFilesFromDisk } from "@/lib/announcements/file-storage";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

const UuidSchema = z.string().uuid();
const UpdateAnnouncementSchema = z.object({
  titulo: z.string().trim().min(2).max(200),
  contenidoHtml: z.string().min(1).max(200_000),
  adjuntoIds: z.array(z.string().uuid()).max(20).optional().default([]),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_aviso_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const aviso = await getAnnouncementById(getDb(), auth.actor, id);
  if (!aviso) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { aviso },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_aviso_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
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

  const parsed = UpdateAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_announcement_payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const env = getServerEnv();
    const result = await updateAnnouncement(db, auth.actor, {
      avisoId: id,
      ...parsed.data,
    });

    if (!result) {
      return NextResponse.json(
        { error: "not_found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (result.removedStorageKeys.length > 0) {
      await deleteAnnouncementFilesFromDisk({
        mediaRootPath: env.MEDIA_ROOT_PATH,
        storageKeys: result.removedStorageKeys,
      });
    }

    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "announcement_updated",
      recurso: `/api/avisos/${id}`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: {
        avisoId: id,
        attachmentsCount: result.aviso.adjuntos.length,
      },
    });

    return NextResponse.json(
      { ok: true, aviso: result.aviso },
      { status: 200, headers: { "Cache-Control": "no-store" } },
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

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_aviso_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = getDb();
  const env = getServerEnv();
  const res = await deleteAnnouncement(db, auth.actor, id);

  if (!res.deleted) {
    return NextResponse.json(
      { error: "not_found" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (res.removedStorageKeys.length > 0) {
    await deleteAnnouncementFilesFromDisk({
      mediaRootPath: env.MEDIA_ROOT_PATH,
      storageKeys: res.removedStorageKeys,
    });
  }

  await recordAuditEvent(db, {
    perfilId: auth.actor.perfilId,
    tipoEvento: "announcement_deleted",
    recurso: `/api/avisos/${id}`,
    rawIp: auth.rawIp,
    rawUserAgent: auth.rawUserAgent,
    hashSalt: env.SECURITY_HASH_SALT,
    metadatos: { avisoId: id },
  });

  return NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
