import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/singleton";
import { getAnnouncementFileForDelivery } from "@/lib/announcements/announcements-service";
import { resolveAnnouncementFilePath } from "@/lib/announcements/file-storage";
import { getServerEnv } from "@/lib/env/server";
import { InvalidMediaPathError } from "@/lib/media/accel-redirect";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";

const UuidSchema = z.string().uuid();

function buildContentDisposition(
  mode: "inline" | "attachment",
  fileName: string,
): string {
  const asciiSafe = fileName
    .replace(/[\r\n"\\]/g, "_")
    .replace(/[^\x20-\x7e]/g, "_");
  const utf8Encoded = encodeURIComponent(fileName);
  return `${mode}; filename="${asciiSafe}"; filename*=UTF-8''${utf8Encoded}`;
}

/**
 * Authenticated delivery of announcement inline images and downloadable attachments.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!UuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "invalid_file_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const record = await getAnnouncementFileForDelivery(getDb(), auth.actor, id);
  if (!record) {
    return NextResponse.json(
      { error: "not_found_or_forbidden" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const env = getServerEnv();
    const absPath = resolveAnnouncementFilePath({
      mediaRootPath: env.MEDIA_ROOT_PATH,
      claveAlmacenamiento: record.claveAlmacenamiento,
    });

    let fileInfo;
    try {
      fileInfo = await stat(absPath);
    } catch {
      return NextResponse.json(
        { error: "file_not_found_on_disk" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const forceDownload = request.nextUrl.searchParams.get("download") === "1";
    const mode =
      record.tipoUso === "imagen_inline" && !forceDownload
        ? "inline"
        : "attachment";

    const stream = createReadStream(absPath);
    const webStream = Readable.toWeb(stream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": record.mimeType,
        "Content-Length": String(fileInfo.size),
        "Content-Disposition": buildContentDisposition(
          mode,
          record.nombreOriginal,
        ),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof InvalidMediaPathError) {
      return NextResponse.json(
        { error: "invalid_media_path" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw err;
  }
}
