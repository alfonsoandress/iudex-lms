import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthorizedMaterialForDelivery } from "@/db/repositories/materials";
import { getDb } from "@/db/singleton";
import { getServerEnv } from "@/lib/env/server";
import {
  buildAccelRedirectHeaders,
  InvalidMediaPathError,
  sanitizeRelativeStoragePath,
} from "@/lib/media/accel-redirect";
import { authorizeMediaApiRequest } from "@/lib/media/authorize-request";
import { recordAuditEvent } from "@/lib/security/audit-service";

function detectContentType(storageKey: string): string {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith(".mp4")) return "video/mp4";
  return "application/pdf";
}

/**
 * Authorizes a material against calendar rules and delegates binary delivery to
 * Nginx via X-Accel-Redirect in production. In local development (direct Next.js
 * on :3000 without Nginx), streams directly from MEDIA_ROOT_PATH with HTTP Range
 * support so real local PDFs and MP4 videos render immediately.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authorizeMediaApiRequest();
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const db = getDb();
  const material = await getAuthorizedMaterialForDelivery(db, auth.actor, id);

  if (!material) {
    return NextResponse.json(
      { error: "not_found_or_forbidden" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const isDirectMp4 =
    material.tipo === "video_hls" &&
    material.claveAlmacenamiento.toLowerCase().endsWith(".mp4");

  if (
    material.tipo !== "pdf" &&
    material.tipo !== "esquema" &&
    material.tipo !== "presentacion" &&
    material.tipo !== "preguntas_respuestas" &&
    !isDirectMp4
  ) {
    return NextResponse.json(
      { error: "not_found_or_forbidden" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const safeKey = sanitizeRelativeStoragePath(material.claveAlmacenamiento);
    const contentType = detectContentType(safeKey);
    const env = getServerEnv();

    await recordAuditEvent(db, {
      perfilId: auth.actor.perfilId,
      tipoEvento: isDirectMp4
        ? "material_video_accessed"
        : "material_pdf_accessed",
      recurso: `/api/aula/materiales/${material.id}/archivo`,
      rawIp: auth.rawIp,
      rawUserAgent: auth.rawUserAgent,
      hashSalt: env.SECURITY_HASH_SALT,
      metadatos: { materialId: material.id, tipo: material.tipo },
    });

    if (process.env.NODE_ENV === "development") {
      const rootDir = path.resolve(env.MEDIA_ROOT_PATH);
      const absolutePath = path.resolve(rootDir, safeKey);
      if (!absolutePath.startsWith(`${rootDir}${path.sep}`)) {
        throw new InvalidMediaPathError("Resolved path escapes MEDIA_ROOT_PATH");
      }

      let fileInfo;
      try {
        fileInfo = await stat(absolutePath);
      } catch {
        return NextResponse.json(
          { error: "file_not_found_on_disk" },
          { status: 404, headers: { "Cache-Control": "no-store" } },
        );
      }

      const fileSize = fileInfo.size;
      const rangeHeader = request.headers.get("range");

      if (rangeHeader && rangeHeader.startsWith("bytes=")) {
        const [rawStart, rawEnd] = rangeHeader.replace("bytes=", "").split("-");
        const start = Number.parseInt(rawStart || "0", 10);
        const end = rawEnd
          ? Math.min(Number.parseInt(rawEnd, 10), fileSize - 1)
          : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);

        if (
          Number.isNaN(start) ||
          Number.isNaN(end) ||
          start < 0 ||
          start >= fileSize ||
          end < start
        ) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${fileSize}` },
          });
        }

        const chunkStream = createReadStream(absolutePath, { start, end });
        const webStream = Readable.toWeb(chunkStream) as ReadableStream;
        return new NextResponse(webStream, {
          status: 206,
          headers: {
            "Content-Type": contentType,
            "Content-Range": `bytes ${start}-${end}/${fileSize}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(end - start + 1),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }

      const fullStream = createReadStream(absolutePath);
      const webStream = Readable.toWeb(fullStream) as ReadableStream;
      return new NextResponse(webStream, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(fileSize),
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const accelHeaders = buildAccelRedirectHeaders({
      internalPrefix: "/_internal/media",
      storageKey: safeKey,
      contentType,
      disposition: { mode: "inline", filename: material.nombreDescarga },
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
