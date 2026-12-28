import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import {
  bloques,
  materiales,
  subtemas,
  temas,
} from "@/db/schema/curriculum";
import { perfiles } from "@/db/schema/identity";
import { entregasPdf, solicitudesCopiaPdf } from "@/db/schema/operations";
import {
  createOrReusePdfCopyRequest,
  hashDownloadToken,
  listStudentPdfCopyRequests,
  redeemOneTimePdfDownload,
} from "./copy-request-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("pdf copy request & atomic one-time download redemption (PostgreSQL 16)", () => {
  let conn: DatabaseConnection;
  let studentA: ActorContext;
  let studentB: ActorContext;
  let publishedPdfId: string;
  let publishedSlideId: string;
  let futurePdfId: string;
  let videoId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [pA, pB] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `pdf-a-${suffix}@example.com`,
          nombre: "Alumna A",
          dni: `1111${suffix.slice(-4)}A`,
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `pdf-b-${suffix}@example.com`,
          nombre: "Alumno B",
          dni: `2222${suffix.slice(-4)}B`,
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    if (!pA || !pB) {
      throw new Error("Failed to seed test profiles");
    }

    studentA = {
      perfilId: pA.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    studentB = {
      perfilId: pB.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [bloque] = await conn.db
      .insert(bloques)
      .values({
        slug: `pdf-blk-${suffix}`,
        tituloVisible: "Bloque Test PDF",
        orden: 99,
      })
      .returning();
    if (!bloque) throw new Error("Failed to seed bloque");

    const [tema] = await conn.db
      .insert(temas)
      .values({
        bloqueId: bloque.id,
        slug: `pdf-t-${suffix}`,
        numeroTema: 99,
        tituloVisible: "Tema Test PDF",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();
    if (!tema) throw new Error("Failed to seed tema");

    const [subtema] = await conn.db
      .insert(subtemas)
      .values({
        temaId: tema.id,
        slug: `pdf-st-${suffix}`,
        tituloVisible: "Subtema Test PDF",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();
    if (!subtema) throw new Error("Failed to seed subtema");

    const [pubPdf, pubSlide, futPdf, vid] = await conn.db
      .insert(materiales)
      .values([
        {
          subtemaId: subtema.id,
          tipo: "pdf",
          claveAlmacenamiento: `org/t01/pdf-${suffix}.pdf`,
          tituloVisible: "Tema 1 — Constitución Española",
          nombreDescarga: "Tema-01-Constitucion-Espanola.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          subtemaId: subtema.id,
          tipo: "presentacion",
          claveAlmacenamiento: `slides/t01/slide-${suffix}.pdf`,
          tituloVisible: "Presentación — Tema 1",
          nombreDescarga: "Presentacion-Tema-01.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          subtemaId: subtema.id,
          tipo: "pdf",
          claveAlmacenamiento: `org/t02/pdf-future-${suffix}.pdf`,
          tituloVisible: "Tema 2 — Futuro",
          nombreDescarga: "Tema-02-Futuro.pdf",
          estadoVisibilidad: "programado",
          fechaPublicacion: new Date(Date.now() + 86_400_000),
        },
        {
          subtemaId: subtema.id,
          tipo: "video_hls",
          claveAlmacenamiento: `org/t01/vid-${suffix}/index.m3u8`,
          tituloVisible: "Clase en Vídeo",
          nombreDescarga: "Clase-Video.m3u8",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
      ])
      .returning();

    if (!pubPdf || !pubSlide || !futPdf || !vid) {
      throw new Error("Failed to seed test materials");
    }

    publishedPdfId = pubPdf.id;
    publishedSlideId = pubSlide.id;
    futurePdfId = futPdf.id;
    videoId = vid.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("creates requests idempotently and rejects unpublished or non-PDF materials", async () => {
    const blockedFuture = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      futurePdfId,
    );
    expect(blockedFuture.status).toBe("material_unavailable");

    const blockedVideo = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      videoId,
    );
    expect(blockedVideo.status).toBe("material_unavailable");

    const first = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      publishedPdfId,
    );
    expect(first.status).toBe("created");
    if (first.status !== "created") throw new Error("expected created");

    const slideReq = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      publishedSlideId,
    );
    expect(slideReq.status).toBe("created");

    const second = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      publishedPdfId,
    );
    expect(second.status).toBe("reused");
    if (second.status !== "reused") throw new Error("expected reused");
    expect(second.request.id).toBe(first.request.id);

    const listA = await listStudentPdfCopyRequests(conn.db, studentA);
    const listB = await listStudentPdfCopyRequests(conn.db, studentB);
    expect(listA.some((r) => r.id === first.request.id)).toBe(true);
    expect(listB.some((r) => r.id === first.request.id)).toBe(false);
  });

  it("redeems a one-time token atomically at most once and enforces ownership and expiry", async () => {
    const req = await createOrReusePdfCopyRequest(
      conn.db,
      studentA,
      publishedPdfId,
    );
    if (req.status === "material_unavailable") {
      throw new Error("expected valid request");
    }
    const solicitudId = req.request.id;
    const rawToken = `tok_${Date.now()}_secret`;

    await conn.db
      .update(solicitudesCopiaPdf)
      .set({ estado: "lista" })
      .where(eq(solicitudesCopiaPdf.id, solicitudId));

    await conn.db.insert(entregasPdf).values({
      solicitudId,
      rutaTemporal: `${solicitudId}.pdf`,
      tokenCanjeHash: hashDownloadToken(rawToken),
      expiraEn: new Date(Date.now() + 30 * 60_000),
    });

    // Student B cannot redeem Student A's request.
    const crossTenant = await redeemOneTimePdfDownload(conn.db, studentB, {
      solicitudId,
      rawToken,
    });
    expect(crossTenant.status).toBe("not_found");

    // Wrong token fails without consuming the delivery.
    const wrongToken = await redeemOneTimePdfDownload(conn.db, studentA, {
      solicitudId,
      rawToken: "wrong_token",
    });
    expect(wrongToken.status).toBe("invalid_token");

    // Concurrent redemption race: strictly one succeeds, the other fails.
    const [race1, race2] = await Promise.all([
      redeemOneTimePdfDownload(conn.db, studentA, { solicitudId, rawToken }),
      redeemOneTimePdfDownload(conn.db, studentA, { solicitudId, rawToken }),
    ]);

    const statuses = [race1.status, race2.status].sort();
    expect(statuses).toEqual(["already_redeemed", "redeemed"]);

    const winner = race1.status === "redeemed" ? race1 : race2;
    if (winner.status !== "redeemed") throw new Error("expected winner");
    expect(winner.delivery.nombreDescarga).toBe(
      "Tema-01-Constitucion-Espanola.pdf",
    );
    expect(winner.delivery.rutaTemporal).toBe(`${solicitudId}.pdf`);

    // A third attempt also fails with already_redeemed.
    const third = await redeemOneTimePdfDownload(conn.db, studentA, {
      solicitudId,
      rawToken,
    });
    expect(third.status).toBe("already_redeemed");

    // Expired delivery for Student B transitions to expired.
    const reqB = await createOrReusePdfCopyRequest(
      conn.db,
      studentB,
      publishedPdfId,
    );
    if (reqB.status === "material_unavailable") throw new Error("expected reqB");
    await conn.db
      .update(solicitudesCopiaPdf)
      .set({ estado: "lista" })
      .where(eq(solicitudesCopiaPdf.id, reqB.request.id));
    await conn.db.insert(entregasPdf).values({
      solicitudId: reqB.request.id,
      rutaTemporal: `${reqB.request.id}.pdf`,
      tokenCanjeHash: hashDownloadToken("expired_tok"),
      expiraEn: new Date(Date.now() - 5_000),
    });

    const expiredRes = await redeemOneTimePdfDownload(conn.db, studentB, {
      solicitudId: reqB.request.id,
      rawToken: "expired_tok",
    });
    expect(expiredRes.status).toBe("expired");
  });
});
