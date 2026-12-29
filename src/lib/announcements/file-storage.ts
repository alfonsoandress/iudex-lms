import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  InvalidMediaPathError,
  sanitizeRelativeStoragePath,
} from "@/lib/media/accel-redirect";

export type TipoArchivoAviso = "imagen_inline" | "adjunto";

export const MAX_INLINE_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const ALLOWED_ATTACHMENT_MIME_TO_EXT: Record<string, string> = {
  ...ALLOWED_IMAGE_MIME_TO_EXT,
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "application/vnd.oasis.opendocument.presentation": "odp",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
};

const ALLOWED_ATTACHMENT_EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  txt: "text/plain",
  csv: "text/csv",
  zip: "application/zip",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export class InvalidAnnouncementUploadError extends Error {
  readonly code:
    | "file_too_large"
    | "empty_file"
    | "unsupported_file_type"
    | "invalid_file_signature";

  constructor(
    code:
      | "file_too_large"
      | "empty_file"
      | "unsupported_file_type"
      | "invalid_file_signature",
    message: string,
  ) {
    super(message);
    this.name = "InvalidAnnouncementUploadError";
    this.code = code;
  }
}

export function sanitizeDisplayFileName(rawName: string): string {
  const base = path
    .basename(rawName.replace(/\\/g, "/"))
    .replace(/[\r\n\0"<>|:*?]/g, "")
    .trim();
  if (!base) return "archivo";
  return base.slice(0, 160);
}

function matchesMagicBytes(buffer: Buffer, ext: string): boolean {
  if (ext === "png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (ext === "jpg" || ext === "jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (ext === "gif") {
    const header = buffer.subarray(0, 6).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (ext === "webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (ext === "pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return true;
}

export function validateAnnouncementUpload(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  tipoUso: TipoArchivoAviso;
}): {
  safeName: string;
  resolvedMimeType: string;
  extension: string;
  tamanoBytes: number;
} {
  const { buffer, tipoUso } = params;
  if (buffer.length === 0) {
    throw new InvalidAnnouncementUploadError(
      "empty_file",
      "El archivo está vacío.",
    );
  }

  const maxBytes =
    tipoUso === "imagen_inline" ? MAX_INLINE_IMAGE_BYTES : MAX_ATTACHMENT_BYTES;
  if (buffer.length > maxBytes) {
    throw new InvalidAnnouncementUploadError(
      "file_too_large",
      tipoUso === "imagen_inline"
        ? "La imagen supera el límite de 10 MB."
        : "El archivo adjunto supera el límite de 15 MB.",
    );
  }

  const safeName = sanitizeDisplayFileName(params.originalName);
  const rawExt = path.extname(safeName).replace(/^\./, "").toLowerCase();
  const normalizedMime = params.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";

  if (tipoUso === "imagen_inline") {
    let ext = ALLOWED_IMAGE_MIME_TO_EXT[normalizedMime];
    let resolvedMime = normalizedMime;
    if (!ext && rawExt in ALLOWED_ATTACHMENT_EXT_TO_MIME) {
      const candidateMime = ALLOWED_ATTACHMENT_EXT_TO_MIME[rawExt]!;
      if (candidateMime in ALLOWED_IMAGE_MIME_TO_EXT) {
        ext = ALLOWED_IMAGE_MIME_TO_EXT[candidateMime]!;
        resolvedMime = candidateMime;
      }
    }
    if (!ext) {
      throw new InvalidAnnouncementUploadError(
        "unsupported_file_type",
        "Solo se permiten imágenes PNG, JPG, WebP o GIF.",
      );
    }
    if (!matchesMagicBytes(buffer, ext)) {
      throw new InvalidAnnouncementUploadError(
        "invalid_file_signature",
        "El contenido del archivo no corresponde con una imagen válida.",
      );
    }
    return {
      safeName,
      resolvedMimeType: resolvedMime,
      extension: ext,
      tamanoBytes: buffer.length,
    };
  }

  // Attachment validation
  let ext = ALLOWED_ATTACHMENT_MIME_TO_EXT[normalizedMime];
  let resolvedMime = normalizedMime;

  // Browsers sometimes send application/octet-stream for docx/odt/csv/etc.
  if (
    (!ext || normalizedMime === "application/octet-stream") &&
    rawExt in ALLOWED_ATTACHMENT_EXT_TO_MIME
  ) {
    resolvedMime = ALLOWED_ATTACHMENT_EXT_TO_MIME[rawExt]!;
    ext = ALLOWED_ATTACHMENT_MIME_TO_EXT[resolvedMime] ?? rawExt;
  }

  if (!ext || !resolvedMime) {
    throw new InvalidAnnouncementUploadError(
      "unsupported_file_type",
      "Tipo de archivo no permitido. Usa PDF, Word, Excel, PowerPoint, OpenDocument, TXT, CSV, ZIP o imágenes.",
    );
  }

  if (!matchesMagicBytes(buffer, ext)) {
    throw new InvalidAnnouncementUploadError(
      "invalid_file_signature",
      "El contenido del archivo no coincide con su formato declarado.",
    );
  }

  return {
    safeName,
    resolvedMimeType: resolvedMime,
    extension: ext,
    tamanoBytes: buffer.length,
  };
}

export async function saveAnnouncementFileToDisk(params: {
  mediaRootPath: string;
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  tipoUso: TipoArchivoAviso;
}): Promise<{
  claveAlmacenamiento: string;
  safeName: string;
  resolvedMimeType: string;
  tamanoBytes: number;
}> {
  const validated = validateAnnouncementUpload(params);
  const rootDir = path.resolve(params.mediaRootPath);
  const avisosDir = path.resolve(rootDir, "avisos");
  await mkdir(avisosDir, { recursive: true });

  const fileName = `${randomUUID()}.${validated.extension}`;
  const claveAlmacenamiento = `avisos/${fileName}`;
  const absolutePath = path.resolve(rootDir, claveAlmacenamiento);

  if (!absolutePath.startsWith(`${avisosDir}${path.sep}`)) {
    throw new InvalidMediaPathError("Resolved upload path escapes avisos dir");
  }

  await writeFile(absolutePath, params.buffer);

  return {
    claveAlmacenamiento,
    safeName: validated.safeName,
    resolvedMimeType: validated.resolvedMimeType,
    tamanoBytes: validated.tamanoBytes,
  };
}

export function resolveAnnouncementFilePath(params: {
  mediaRootPath: string;
  claveAlmacenamiento: string;
}): string {
  const safeKey = sanitizeRelativeStoragePath(params.claveAlmacenamiento);
  if (!safeKey.startsWith("avisos/")) {
    throw new InvalidMediaPathError("Announcement file key must live under avisos/");
  }
  const rootDir = path.resolve(params.mediaRootPath);
  const avisosDir = path.resolve(rootDir, "avisos");
  const absolutePath = path.resolve(rootDir, safeKey);
  if (!absolutePath.startsWith(`${avisosDir}${path.sep}`)) {
    throw new InvalidMediaPathError("Resolved path escapes MEDIA_ROOT_PATH/avisos");
  }
  return absolutePath;
}

export async function deleteAnnouncementFilesFromDisk(params: {
  mediaRootPath: string;
  storageKeys: string[];
}): Promise<void> {
  for (const key of params.storageKeys) {
    try {
      const absPath = resolveAnnouncementFilePath({
        mediaRootPath: params.mediaRootPath,
        claveAlmacenamiento: key,
      });
      await unlink(absPath);
    } catch {
      // Ignore already-deleted or missing files on disk
    }
  }
}

export function formatFileSizeEs(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
