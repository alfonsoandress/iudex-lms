import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "../client";
import { runMigrations } from "../migrate";
import { bloques, materiales, subtemas, temas } from "../schema/curriculum";
import { evaluaciones, sesionesEvaluacion } from "../schema/evaluation";
import { perfiles } from "../schema/identity";
import { mensajesTutoria, solicitudesCopiaPdf } from "../schema/operations";
import {
  AuthorizationError,
  getAuthorizedMaterialForDelivery,
  listEvaluationSessionsForActor,
  listPdfRequestsForActor,
  listTutoringMessagesForActor,
  listVisibleMaterialsForActor,
  type ActorContext,
} from "./index";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M1.4 role isolation & calendar visibility matrix (PostgreSQL 16)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(mensajesTutoria);
    await conn.db.delete(solicitudesCopiaPdf);
    await conn.db.delete(sesionesEvaluacion);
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

  it("blocks inactive accounts and students without RGPD consent from all repositories", async () => {
    const unconsentedStudent: ActorContext = {
      perfilId: "00000000-0000-0000-0000-000000000001",
      rol: "alumno",
      activo: true,
      politicaAceptada: false,
    };

    const revokedStudent: ActorContext = {
      perfilId: "00000000-0000-0000-0000-000000000002",
      rol: "alumno",
      activo: false,
      politicaAceptada: true,
    };

    await expect(
      listVisibleMaterialsForActor(conn.db, unconsentedStudent),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      listVisibleMaterialsForActor(conn.db, revokedStudent),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      listPdfRequestsForActor(conn.db, unconsentedStudent),
    ).rejects.toThrow(AuthorizationError);
  });

  it("enforces calendar publication rules for students while allowing teachers full visibility", async () => {
    const now = new Date("2026-06-15T09:00:00+02:00");
    const past = new Date("2026-06-15T08:00:00+02:00");
    const future = new Date("2026-06-16T08:00:00+02:00");

    const [bloque] = await conn.db
      .insert(bloques)
      .values({ slug: "org", tituloVisible: "Organización Judicial", orden: 1 })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({ bloqueId: bloque!.id, slug: "t1", tituloVisible: "Tema 1", orden: 1 })
      .returning();
    const [subtema] = await conn.db
      .insert(subtemas)
      .values({ temaId: tema!.id, slug: "ap1", tituloVisible: "Ap 1", orden: 1 })
      .returning();

    const [publishedPdf, futurePdf, blockedPdf] = await conn.db
      .insert(materiales)
      .values([
        {
          subtemaId: subtema!.id,
          tipo: "pdf",
          claveAlmacenamiento: "org/t1/publicado.pdf",
          tituloVisible: "Tema 1 - Publicado",
          nombreDescarga: "Tema 1 - Publicado.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: past,
        },
        {
          subtemaId: subtema!.id,
          tipo: "pdf",
          claveAlmacenamiento: "org/t1/futuro.pdf",
          tituloVisible: "Tema 1 - Futuro",
          nombreDescarga: "Tema 1 - Futuro.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: future,
        },
        {
          subtemaId: subtema!.id,
          tipo: "pdf",
          claveAlmacenamiento: "org/t1/bloqueado.pdf",
          tituloVisible: "Tema 1 - Bloqueado",
          nombreDescarga: "Tema 1 - Bloqueado.pdf",
          estadoVisibilidad: "bloqueado",
          fechaPublicacion: past,
        },
      ])
      .returning();

    const student: ActorContext = {
      perfilId: "00000000-0000-0000-0000-000000000010",
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    const teacher: ActorContext = {
      perfilId: "00000000-0000-0000-0000-000000000099",
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };

    const studentList = await listVisibleMaterialsForActor(conn.db, student, now);
    expect(studentList).toHaveLength(1);
    expect(studentList[0]?.id).toBe(publishedPdf!.id);
    expect("claveAlmacenamiento" in (studentList[0] ?? {})).toBe(false);

    const teacherList = await listVisibleMaterialsForActor(conn.db, teacher, now);
    expect(teacherList).toHaveLength(3);

    expect(
      await getAuthorizedMaterialForDelivery(conn.db, student, futurePdf!.id, now),
    ).toBeNull();
    expect(
      await getAuthorizedMaterialForDelivery(conn.db, student, blockedPdf!.id, now),
    ).toBeNull();

    const allowedDelivery = await getAuthorizedMaterialForDelivery(
      conn.db,
      student,
      publishedPdf!.id,
      now,
    );
    expect(allowedDelivery?.claveAlmacenamiento).toBe("org/t1/publicado.pdf");
  });

  it("strictly isolates tutoring messages, PDF requests, and evaluation sessions between students", async () => {
    const [teacher, studentA, studentB] = await conn.db
      .insert(perfiles)
      .values([
        { email: "prof@iudex.test", nombre: "Profesor", rol: "profesor", politicaAceptada: true },
        { email: "a@iudex.test", nombre: "Alumno A", rol: "alumno", politicaAceptada: true },
        { email: "b@iudex.test", nombre: "Alumno B", rol: "alumno", politicaAceptada: true },
      ])
      .returning();

    const [bloque] = await conn.db
      .insert(bloques)
      .values({ slug: "org", tituloVisible: "Org", orden: 1 })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({ bloqueId: bloque!.id, slug: "t1", tituloVisible: "T1", orden: 1 })
      .returning();
    const [subtema] = await conn.db
      .insert(subtemas)
      .values({ temaId: tema!.id, slug: "ap1", tituloVisible: "Ap1", orden: 1 })
      .returning();
    const [material] = await conn.db
      .insert(materiales)
      .values({
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org/t1/ap1.pdf",
        tituloVisible: "Tema 1",
        nombreDescarga: "Tema 1.pdf",
        estadoVisibilidad: "publicado",
      })
      .returning();
    const [evaluacion] = await conn.db
      .insert(evaluaciones)
      .values({
        subtemaId: subtema!.id,
        slug: "test-1",
        tipo: "test_apartado",
        tituloVisible: "Test 1",
        estadoVisibilidad: "publicado",
      })
      .returning();

    await conn.db.insert(mensajesTutoria).values([
      {
        alumnoId: studentA!.id,
        emisorId: studentA!.id,
        receptorId: teacher!.id,
        cuerpo: "Duda privada de A",
      },
      {
        alumnoId: studentB!.id,
        emisorId: studentB!.id,
        receptorId: teacher!.id,
        cuerpo: "Duda privada de B",
      },
    ]);

    await conn.db.insert(solicitudesCopiaPdf).values([
      { alumnoId: studentA!.id, materialId: material!.id },
      { alumnoId: studentB!.id, materialId: material!.id },
    ]);

    await conn.db.insert(sesionesEvaluacion).values([
      {
        perfilId: studentA!.id,
        evaluacionId: evaluacion!.id,
        ipHashInicio: "ip-a",
        uaHashInicio: "ua-a",
      },
      {
        perfilId: studentB!.id,
        evaluacionId: evaluacion!.id,
        ipHashInicio: "ip-b",
        uaHashInicio: "ua-b",
      },
    ]);

    const actorA: ActorContext = {
      perfilId: studentA!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
    const actorTeacher: ActorContext = {
      perfilId: teacher!.id,
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };

    // Student A can read own messages, but is rejected from Student B's thread.
    const ownMessages = await listTutoringMessagesForActor(conn.db, actorA, studentA!.id);
    expect(ownMessages).toHaveLength(1);
    expect(ownMessages[0]?.cuerpo).toBe("Duda privada de A");

    await expect(
      listTutoringMessagesForActor(conn.db, actorA, studentB!.id),
    ).rejects.toThrow(AuthorizationError);

    // Teacher can inspect Student B's thread.
    const teacherReadsB = await listTutoringMessagesForActor(conn.db, actorTeacher, studentB!.id);
    expect(teacherReadsB).toHaveLength(1);
    expect(teacherReadsB[0]?.cuerpo).toBe("Duda privada de B");

    // PDF requests and evaluation sessions are isolated per student.
    expect(await listPdfRequestsForActor(conn.db, actorA)).toHaveLength(1);
    expect(await listPdfRequestsForActor(conn.db, actorTeacher)).toHaveLength(2);

    expect(await listEvaluationSessionsForActor(conn.db, actorA)).toHaveLength(1);
    expect(await listEvaluationSessionsForActor(conn.db, actorTeacher)).toHaveLength(2);
  });
});
