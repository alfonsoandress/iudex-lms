import { describe, expect, it } from "vitest";
import {
  InvalidAnnouncementUploadError,
  validateAnnouncementUpload,
} from "./file-storage";
import {
  extractInlineImageIdsFromHtml,
  hasMeaningfulAnnouncementContent,
  sanitizeAnnouncementHtml,
} from "./html-sanitizer";

describe("announcements HTML sanitizer and upload validation", () => {
  it("preserves rich formatting, links, and internal inline images while stripping XSS vectors", () => {
    const validUuid = "11111111-2222-3333-4444-555555555555";
    const dirty = `
      <h1>Aviso importante</h1>
      <h2>Detalles</h2>
      <p><strong>Negrita</strong>, <em>cursiva</em>, <u>subrayado</u> y <s>tachado</s>.</p>
      <ul><li>Punto 1</li></ul>
      <ol><li>Paso 1</li></ol>
      <p><a href="https://www.boe.es" onclick="alert(1)">Ver BOE</a></p>
      <p><a href="javascript:alert('xss')">Malo</a></p>
      <img src="/api/avisos/archivos/${validUuid}" onerror="alert(2)" alt="Esquema" />
      <img src="data:text/html,<script>alert(3)</script>" />
      <script>alert('boom')</script>
      <iframe src="https://evil.example"></iframe>
    `;

    const clean = sanitizeAnnouncementHtml(dirty);

    expect(clean).toContain("<h1>Aviso importante</h1>");
    expect(clean).toContain("<strong>Negrita</strong>");
    expect(clean).toContain("<u>subrayado</u>");
    expect(clean).toContain("<s>tachado</s>");
    expect(clean).toContain("<ul><li>Punto 1</li></ul>");
    expect(clean).toContain("<ol><li>Paso 1</li></ol>");
    expect(clean).toContain('href="https://www.boe.es"');
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).toContain(`src="/api/avisos/archivos/${validUuid}"`);

    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("data:text/html");

    expect(extractInlineImageIdsFromHtml(clean)).toEqual([validUuid]);
    expect(hasMeaningfulAnnouncementContent(clean)).toBe(true);
    expect(hasMeaningfulAnnouncementContent("<p>   <br> </p>")).toBe(false);
  });

  it("validates image and PDF magic bytes and rejects SVG/script uploads", () => {
    // Valid PNG header
    const pngBuf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const validPng = validateAnnouncementUpload({
      buffer: pngBuf,
      originalName: "foto.png",
      mimeType: "image/png",
      tipoUso: "imagen_inline",
    });
    expect(validPng.extension).toBe("png");

    // Valid PDF header
    const pdfBuf = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj");
    const validPdf = validateAnnouncementUpload({
      buffer: pdfBuf,
      originalName: "Calendario Oficial.pdf",
      mimeType: "application/pdf",
      tipoUso: "adjunto",
    });
    expect(validPdf.extension).toBe("pdf");

    // Reject SVG inline image
    expect(() =>
      validateAnnouncementUpload({
        buffer: Buffer.from("<svg onload=alert(1)></svg>"),
        originalName: "evil.svg",
        mimeType: "image/svg+xml",
        tipoUso: "imagen_inline",
      }),
    ).toThrow(InvalidAnnouncementUploadError);

    // Reject fake PNG with wrong magic bytes
    expect(() =>
      validateAnnouncementUpload({
        buffer: Buffer.from("not actually a png"),
        originalName: "fake.png",
        mimeType: "image/png",
        tipoUso: "imagen_inline",
      }),
    ).toThrow(InvalidAnnouncementUploadError);
  });
});
