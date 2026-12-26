export class InvalidMediaPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMediaPathError";
  }
}

// Rejects ASCII control characters, backslashes, and unsafe URI delimiters while
// allowing Unicode Spanish filenames (accents, spaces, parentheses, hyphens).
const UNSAFE_PATH_CHARS_RE = /[\u0000-\u001F\u007F\\?#:*<>|"']/;
const SAFE_HLS_SEGMENT_RE = /^[A-Za-z0-9._-]+\.(m3u8|ts|m4s|mp4)$/;

/**
 * Validates and normalizes a relative storage key under /data/media or /data/tmp-pdf,
 * rejecting any absolute path, null byte, backslash, or '..' traversal segment.
 */
export function sanitizeRelativeStoragePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (
    !trimmed ||
    trimmed.startsWith("/") ||
    UNSAFE_PATH_CHARS_RE.test(trimmed)
  ) {
    throw new InvalidMediaPathError("Storage key contains invalid characters");
  }

  const segments = trimmed.split("/");
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      throw new InvalidMediaPathError("Path traversal segment rejected");
    }
  }

  return segments.join("/");
}

export interface ResolvedHlsAsset {
  storageKey: string;
  contentType: string;
  isManifest: boolean;
}

/**
 * Resolves a requested HLS filename strictly within the parent directory of a
 * material's manifest key (e.g. "org/tema-01/video-01/index.m3u8").
 */
export function resolveHlsAssetKey(
  manifestKey: string,
  requestedSegment: string,
): ResolvedHlsAsset {
  const safeManifest = sanitizeRelativeStoragePath(manifestKey);
  if (!SAFE_HLS_SEGMENT_RE.test(requestedSegment) || requestedSegment.includes("..")) {
    throw new InvalidMediaPathError("Invalid HLS segment filename");
  }

  const lastSlash = safeManifest.lastIndexOf("/");
  if (lastSlash <= 0) {
    throw new InvalidMediaPathError("Manifest key must reside in a subdirectory");
  }

  const baseDir = safeManifest.slice(0, lastSlash);
  const resolvedKey = sanitizeRelativeStoragePath(`${baseDir}/${requestedSegment}`);
  const lower = requestedSegment.toLowerCase();

  let contentType = "video/mp2t";
  let isManifest = false;
  if (lower.endsWith(".m3u8")) {
    contentType = "application/vnd.apple.mpegurl";
    isManifest = true;
  } else if (lower.endsWith(".m4s") || lower.endsWith(".mp4")) {
    contentType = "video/iso.segment";
  }

  return { storageKey: resolvedKey, contentType, isManifest };
}

/**
 * Builds response headers instructing Nginx to serve a protected file directly from disk
 * via X-Accel-Redirect without buffering binary payloads in Node.js memory.
 */
export function buildAccelRedirectHeaders(params: {
  internalPrefix: "/_internal/media" | "/_internal/tmp-pdf";
  storageKey: string;
  contentType: string;
  disposition?: { mode: "inline" | "attachment"; filename: string };
}): Record<string, string> {
  const safeKey = sanitizeRelativeStoragePath(params.storageKey);
  const headers: Record<string, string> = {
    "X-Accel-Redirect": `${params.internalPrefix}/${safeKey}`,
    "Content-Type": params.contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  if (params.disposition) {
    const cleanFilename = params.disposition.filename.replace(/["\\\r\n]/g, "");
    headers["Content-Disposition"] =
      `${params.disposition.mode}; filename="${cleanFilename}"`;
  }

  return headers;
}
