import { describe, expect, it } from "vitest";
import {
  buildAccelRedirectHeaders,
  InvalidMediaPathError,
  resolveHlsAssetKey,
  sanitizeRelativeStoragePath,
} from "./accel-redirect";

describe("Nginx X-Accel-Redirect path safety and headers", () => {
  it("accepts clean canonical keys and rejects path traversal attempts", () => {
    expect(sanitizeRelativeStoragePath("org-judicial/tema-01/ap-01.pdf")).toBe(
      "org-judicial/tema-01/ap-01.pdf",
    );

    const malicious = [
      "../etc/passwd",
      "org-judicial/../../secret.env",
      "/etc/passwd",
      "org\\tema\\file.pdf",
      "org/tema/file.pdf\0.png",
      "",
    ];

    for (const bad of malicious) {
      expect(() => sanitizeRelativeStoragePath(bad)).toThrow(
        InvalidMediaPathError,
      );
    }
  });

  it("resolves valid HLS manifests and segments while rejecting traversal or arbitrary files", () => {
    const manifest = resolveHlsAssetKey(
      "org/tema-01/video-01/index.m3u8",
      "index.m3u8",
    );
    expect(manifest).toEqual({
      storageKey: "org/tema-01/video-01/index.m3u8",
      contentType: "application/vnd.apple.mpegurl",
      isManifest: true,
    });

    const seg = resolveHlsAssetKey(
      "org/tema-01/video-01/index.m3u8",
      "seg_001.ts",
    );
    expect(seg).toEqual({
      storageKey: "org/tema-01/video-01/seg_001.ts",
      contentType: "video/mp2t",
      isManifest: false,
    });

    expect(() =>
      resolveHlsAssetKey("org/tema-01/video-01/index.m3u8", "../other.ts"),
    ).toThrow(InvalidMediaPathError);
    expect(() =>
      resolveHlsAssetKey("org/tema-01/video-01/index.m3u8", "secret.pdf"),
    ).toThrow(InvalidMediaPathError);
  });

  it("builds no-store X-Accel-Redirect headers with clean Content-Disposition", () => {
    const headers = buildAccelRedirectHeaders({
      internalPrefix: "/_internal/media",
      storageKey: "org/tema-01/ap-01.pdf",
      contentType: "application/pdf",
      disposition: { mode: "inline", filename: "Tema 1 - Apartado 1.pdf" },
    });

    expect(headers["X-Accel-Redirect"]).toBe(
      "/_internal/media/org/tema-01/ap-01.pdf",
    );
    expect(headers["Cache-Control"]).toBe("no-store");
    expect(headers["Content-Disposition"]).toBe(
      'inline; filename="Tema 1 - Apartado 1.pdf"',
    );
  });
});
