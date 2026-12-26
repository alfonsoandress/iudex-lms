import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "../client";
import { runMigrations } from "../migrate";
import { bloques, materiales, subtemas, temas } from "./curriculum";
import {
  evaluaciones,
  flashcards,
  opcionesRespuesta,
  preguntas,
  respuestasEvaluacion,
  respuestasFlashcards,
  sesionesEvaluacion,
  sesionesFlashcards,
} from "./evaluation";
import { perfiles } from "./identity";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M1.2 curriculum & evaluation schema (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(respuestasFlashcards);
    await conn.db.delete(sesionesFlashcards);
    await conn.db.delete(flashcards);
    await conn.db.delete(respuestasEvaluacion);
    await conn.db.delete(sesionesEvaluacion);
    await conn.db.delete(opcionesRespuesta);
    await conn.db.delete(preguntas);
    await conn.db.delete(evaluaciones);
    await conn.db.delete(materiales);
    await conn.db.delete(subtemas);
    await conn.db.delete(temas);
    await conn.db.delete(bloques);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("maps canonical storage keys to clean display and download names without duplicating files", async () => {
    const [bloque] = await conn.db
      .insert(bloques)
      .values({
        slug: "organizacion-judicial",
        tituloVisible: "Organización Judicial",
        orden: 1,
      })
      .returning();

    const [tema] = await conn.db
      .insert(temas)
      .values({
        bloqueId: bloque!.id,
        slug: "tema-01",
        numeroTema: 1,
        tituloVisible: "Tema 1. La Constitución Española de 1978",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [subtema] = await conn.db
      .insert(subtemas)
      .values({
        temaId: tema!.id,
        slug: "apartado-01",
        tituloVisible: "Apartado 1. Principios Generales",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [pdf] = await conn.db
      .insert(materiales)
      .values({
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org-judicial/tema-01/apartado-01.pdf",
        tituloVisible: "Tema 1 - Apartado 1. La Constitución Española de 1978",
        nombreDescarga: "Tema 1 - Apartado 1. La Constitucion Espanola.pdf",
        estadoVisibilidad: "publicado",
        fechaPublicacion: new Date("2026-01-10T08:00:00+01:00"),
      })
      .returning();

    expect(pdf?.claveAlmacenamiento).toBe("org-judicial/tema-01/apartado-01.pdf");
    expect(pdf?.tituloVisible).toContain("Constitución Española");

    await expect(
      conn.db.insert(materiales).values({
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org-judicial/tema-01/apartado-01.pdf",
        tituloVisible: "Duplicado",
        nombreDescarga: "Duplicado.pdf",
      }),
    ).rejects.toThrow();
  });

  it("supports Casos Practicos with shared legal scenario, single correct option, and idempotent answers", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "opositor@iudex.test",
        nombre: "Opositor Demo",
        rol: "alumno",
      })
      .returning();

    const [bloque] = await conn.db
      .insert(bloques)
      .values({
        slug: "casos-practicos",
        tituloVisible: "Casos Prácticos",
        orden: 4,
      })
      .returning();

    const [caso] = await conn.db
      .insert(evaluaciones)
      .values({
        bloqueId: bloque!.id,
        slug: "caso-practico-01",
        tipo: "caso_practico",
        tituloVisible: "Caso Práctico 1 — Demanda de Juicio Verbal",
        enunciadoCompartido:
          "En fecha 10 de enero se presenta demanda de juicio verbal por cuantía de 4.500 euros...",
        estadoVisibilidad: "publicado",
        fechaPublicacion: new Date("2026-01-10T08:00:00+01:00"),
      })
      .returning();

    expect(caso?.enunciadoCompartido).toContain("juicio verbal");

    const [pregunta] = await conn.db
      .insert(preguntas)
      .values({
        evaluacionId: caso!.id,
        orden: 1,
        enunciado: "¿Es preceptiva la intervención de abogado y procurador?",
        referenciaLegal: "Art. 23 y 31 LEC",
      })
      .returning();

    const [opcionCorrecta] = await conn.db
      .insert(opcionesRespuesta)
      .values({
        preguntaId: pregunta!.id,
        orden: 1,
        texto: "Sí, porque supera los 2.000 euros.",
        esCorrecta: true,
      })
      .returning();

    // A second correct option for the same question must be rejected by PostgreSQL.
    await expect(
      conn.db.insert(opcionesRespuesta).values({
        preguntaId: pregunta!.id,
        orden: 2,
        texto: "Otra opción marcada como correcta por error.",
        esCorrecta: true,
      }),
    ).rejects.toThrow();

    const [sesion] = await conn.db
      .insert(sesionesEvaluacion)
      .values({
        perfilId: student!.id,
        evaluacionId: caso!.id,
        ipHashInicio: "ip-hash",
        uaHashInicio: "ua-hash",
      })
      .returning();

    await conn.db.insert(respuestasEvaluacion).values({
      sesionId: sesion!.id,
      preguntaId: pregunta!.id,
      opcionId: opcionCorrecta!.id,
      esCorrecta: true,
    });

    // Duplicate answer for the same (sesion_id, pregunta_id) must be rejected.
    await expect(
      conn.db.insert(respuestasEvaluacion).values({
        sesionId: sesion!.id,
        preguntaId: pregunta!.id,
        opcionId: opcionCorrecta!.id,
        esCorrecta: true,
      }),
    ).rejects.toThrow();
  });

  it("enforces idempotency on flashcard session responses", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "flash@iudex.test",
        nombre: "Alumno Flash",
        rol: "alumno",
      })
      .returning();

    const [bloque] = await conn.db
      .insert(bloques)
      .values({ slug: "proc", tituloVisible: "Procedimiento", orden: 2 })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({
        bloqueId: bloque!.id,
        slug: "tema-16",
        tituloVisible: "Tema 16",
        orden: 1,
      })
      .returning();
    const [subtema] = await conn.db
      .insert(subtemas)
      .values({
        temaId: tema!.id,
        slug: "ap-1",
        tituloVisible: "Apartado 1",
        orden: 1,
      })
      .returning();

    const [card] = await conn.db
      .insert(flashcards)
      .values({
        subtemaId: subtema!.id,
        orden: 1,
        anverso: "Plazo de contestación en juicio ordinario",
        reverso: "20 días hábiles (art. 404 LEC)",
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [sesion] = await conn.db
      .insert(sesionesFlashcards)
      .values({
        perfilId: student!.id,
        subtemaId: subtema!.id,
      })
      .returning();

    await conn.db.insert(respuestasFlashcards).values({
      sesionId: sesion!.id,
      flashcardId: card!.id,
      acertada: true,
    });

    await expect(
      conn.db.insert(respuestasFlashcards).values({
        sesionId: sesion!.id,
        flashcardId: card!.id,
        acertada: false,
      }),
    ).rejects.toThrow();
  });
});
