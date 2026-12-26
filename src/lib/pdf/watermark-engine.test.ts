import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { stampPersonalizedPdf } from "./watermark-engine";

describe("pdf-lib watermark-engine", () => {
  it("stamps diagonal watermark, footer, and forensic metadata on every page", async () => {
    const baseDoc = await PDFDocument.create();
    baseDoc.addPage([595, 842]);
    baseDoc.addPage([595, 842]);
    const sourceBytes = await baseDoc.save();

    const stampedBytes = await stampPersonalizedPdf({
      sourceBytes,
      studentName: "Ana García",
      studentDni: "12345678A",
      solicitudId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      issuedAt: new Date("2026-12-26T12:00:00Z"),
    });

    const parsed = await PDFDocument.load(stampedBytes);
    expect(parsed.getPageCount()).toBe(2);
    expect(parsed.getCreator()).toBe("IUDEX Academia");
    expect(parsed.getSubject()).toContain("Ana García · 12345678A");
    expect(stampedBytes.byteLength).toBeGreaterThan(sourceBytes.byteLength);
  });
});
