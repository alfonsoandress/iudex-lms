import { describe, expect, it } from "vitest";
import { createDb } from "./client";
import {
  autorizacionesAcceso,
  bloques,
  consentimientosPrivacidad,
  evaluaciones,
  flashcards,
  materiales,
  mensajesTutoria,
  opcionesRespuesta,
  perfiles,
  preguntas,
  sesionesEstudio,
  solicitudesCopiaPdf,
  subtemas,
  temas,
} from "./schema";
import { seedDemo } from "./seed-demo";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M1.5 seed:demo synthetic dataset (PostgreSQL 16 integration)", () => {
  it("runs twice consecutively with zero duplicates (100% idempotent)", async () => {
    // Clean test DB first so counts reflect strictly the synthetic demo seed.
    const { pool, db } = createDb(TEST_DATABASE_URL);
    try {
      await db.delete(mensajesTutoria);
      await db.delete(solicitudesCopiaPdf);
      await db.delete(sesionesEstudio);
      await db.delete(flashcards);
      await db.delete(opcionesRespuesta);
      await db.delete(preguntas);
      await db.delete(evaluaciones);
      await db.delete(materiales);
      await db.delete(subtemas);
      await db.delete(temas);
      await db.delete(bloques);
      await db.delete(consentimientosPrivacidad);
      await db.delete(autorizacionesAcceso);
      await db.delete(perfiles);
    } finally {
      await pool.end();
    }

    const firstRun = await seedDemo(TEST_DATABASE_URL);
    const secondRun = await seedDemo(TEST_DATABASE_URL);

    expect(firstRun).toEqual({
      perfiles: 5,
      bloques: 3,
      materiales: 3,
      evaluaciones: 2,
      flashcards: 2,
    });
    expect(secondRun).toEqual(firstRun);
  });
});
