import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/singleton";
import { registerUploadedAnnouncementFile } from "@/lib/announcements/announcements-service";
import {
  InvalidAnnouncementUploadError,
  saveAnnouncementFileToDisk,
  type TipoArchivoAviso,
} from "@/lib/announcements/file-storage";
import { getPublicEnv } from "@/lib/env/public";
import { getServerEnv } from "@/lib/env/server";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";
import { isTrustedMutationOrigin } from "@/lib/security/origin-guard";

/**
 * Uploads an inline image or downloadable attachment for an announcement (teacher-only).
 */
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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "invalid_multipart_form" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const fileEntry = formData.get("file");
  const rawTipo = formData.get("tipoUso");
  const tipoUso: TipoArchivoAviso =
    rawTipo === "imagen_inline" ? "imagen_inline" : "adjunto";

  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "missing_file" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const env = getServerEnv();

    const saved = await saveAnnouncementFileToDisk({
      mediaRootPath: env.MEDIA_ROOT_PATH,
      buffer,
      originalName: fileEntry.name || "archivo",
      mimeType: fileEntry.type || "application/octet-stream",
      tipoUso,
    });

    const db = getDb();
    const archivo = await registerUploadedAnnouncementFile(db, auth.actor, {
      tipoUso,
      nombreOriginal: saved.safeName,
      mimeType: saved.resolvedMimeType,
      tamanoBytes: saved.tamanoBytes,
      claveAlmacenamiento: saved.claveAlmacenamiento,
    });

    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: "announcement_file_uploaded",
      recurso: `/api/avisos/archivos/${archivo.id}`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: {
        archivoId: archivo.id,
        tipoUso,
        tamanoBytes: archivo.tamanoBytes,
      },
    });

    return NextResponse.json(
      { ok: true, archivo },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof InvalidAnnouncementUploadError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw err;
  }
}
