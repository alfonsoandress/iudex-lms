import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "../client";
import { runMigrations } from "../migrate";
import { bloques, materiales, subtemas, temas } from "./curriculum";
import { perfiles } from "./identity";
import {
  entregasNotificacion,
  entregasPdf,
  mensajesTutoria,
  outboxNotificaciones,
  solicitudesCopiaPdf,
} from "./operations";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M1.3 operations schema (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(entregasNotificacion);
    await conn.db.delete(outboxNotificaciones);
    await conn.db.delete(mensajesTutoria);
    await conn.db.delete(entregasPdf);
    await conn.db.delete(solicitudesCopiaPdf);
    await conn.db.delete(materiales);
    await conn.db.delete(subtemas);
    await conn.db.delete(temas);
    await conn.db.delete(bloques);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("enforces single in-flight PDF request per (alumno_id, material_id) and unique one-time download token", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({ email: "pdf.alumno@iudex.test", nombre: "Alumno PDF", rol: "alumno" })
      .returning();
    const [teacher] = await conn.db
      .insert(perfiles)
      .values({ email: "pdf.prof@iudex.test", nombre: "Profesor PDF", rol: "profesor" })
      .returning();

    const [bloque] = await conn.db
      .insert(bloques)
      .values({ slug: "org", tituloVisible: "Organización", orden: 1 })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({ bloqueId: bloque!.id, slug: "t1", tituloVisible: "Tema 1", orden: 1 })
      .returning();
    const [subtema] = await conn.db
      .insert(subtemas)
      .values({ temaId: tema!.id, slug: "ap1", tituloVisible: "Ap 1", orden: 1 })
      .returning();
    const [material] = await conn.db
      .insert(materiales)
      .values({
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org/t1/ap1.pdf",
        tituloVisible: "Tema 1 - Apartado 1",
        nombreDescarga: "Tema 1 - Apartado 1.pdf",
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [solicitud] = await conn.db
      .insert(solicitudesCopiaPdf)
      .values({
        alumnoId: student!.id,
        materialId: material!.id,
        estado: "pendiente",
      })
      .returning();

    // Duplicate active request for the same student and material must fail.
    await expect(
      conn.db.insert(solicitudesCopiaPdf).values({
        alumnoId: student!.id,
        materialId: material!.id,
        estado: "pendiente",
      }),
    ).rejects.toThrow();

    await conn.db
      .update(solicitudesCopiaPdf)
      .set({ estado: "lista", revisadoPor: teacher!.id, revisadoEn: new Date() })
      .where(eq(solicitudesCopiaPdf.id, solicitud!.id));

    const [entrega] = await conn.db
      .insert(entregasPdf)
      .values({
        solicitudId: solicitud!.id,
        rutaTemporal: "/data/tmp-pdf/entrega-1.pdf",
        tokenCanjeHash: "sha256:token-unico-1",
        expiraEn: new Date(Date.now() + 3600_000),
      })
      .returning();

    expect(entrega?.tokenCanjeHash).toBe("sha256:token-unico-1");

    // Duplicate delivery for the same request must fail.
    await expect(
      conn.db.insert(entregasPdf).values({
        solicitudId: solicitud!.id,
        rutaTemporal: "/data/tmp-pdf/entrega-2.pdf",
        tokenCanjeHash: "sha256:token-unico-2",
        expiraEn: new Date(Date.now() + 3600_000),
      }),
    ).rejects.toThrow();
  });

  it("persists asymmetric tutoring messages and idempotent Telegram outbox notifications", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({ email: "chat.alumno@iudex.test", nombre: "Alumno Chat", rol: "alumno" })
      .returning();
    const [teacher] = await conn.db
      .insert(perfiles)
      .values({ email: "chat.prof@iudex.test", nombre: "Profesor Chat", rol: "profesor" })
      .returning();

    const [msg] = await conn.db
      .insert(mensajesTutoria)
      .values({
        alumnoId: student!.id,
        emisorId: student!.id,
        receptorId: teacher!.id,
        cuerpo: "¿Qué artículo regula el plazo de contestación?",
      })
      .returning();

    expect(msg?.alumnoId).toBe(student!.id);

    const [outbox] = await conn.db
      .insert(outboxNotificaciones)
      .values({
        canal: "telegram_grupo",
        tipoEvento: "material_publicado",
        claveIdempotencia: "pub:2026-01-10:tema-01",
        payload: { texto: "Nuevo material publicado: Tema 1" },
      })
      .returning();

    // Duplicate idempotency key must be rejected to prevent double Telegram sends.
    await expect(
      conn.db.insert(outboxNotificaciones).values({
        canal: "telegram_grupo",
        tipoEvento: "material_publicado",
        claveIdempotencia: "pub:2026-01-10:tema-01",
        payload: { texto: "Duplicado" },
      }),
    ).rejects.toThrow();

    const [delivery] = await conn.db
      .insert(entregasNotificacion)
      .values({
        outboxId: outbox!.id,
        proveedorMensajeId: "tg-msg-42",
        codigoHttp: 200,
        exitoso: true,
      })
      .returning();

    expect(delivery?.exitoso).toBe(true);
  });
});
