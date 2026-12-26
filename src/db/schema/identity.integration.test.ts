import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "../client";
import { runMigrations } from "../migrate";
import {
  autorizacionesAcceso,
  consentimientosPrivacidad,
  eventosAuditoria,
  perfiles,
  sesionesEstudio,
} from "./identity";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M1.1 identity schema (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(eventosAuditoria);
    await conn.db.delete(sesionesEstudio);
    await conn.db.delete(consentimientosPrivacidad);
    await conn.db.delete(autorizacionesAcceso);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("enforces unique email on perfiles and whitelist autorizaciones_acceso", async () => {
    const [teacher] = await conn.db
      .insert(perfiles)
      .values({
        email: "profesor@iudex.test",
        nombre: "Profesor Demo",
        rol: "profesor",
        politicaAceptada: true,
        politicaVersionAceptada: "1.0",
      })
      .returning();

    expect(teacher?.id).toBeDefined();

    await expect(
      conn.db.insert(perfiles).values({
        email: "profesor@iudex.test",
        nombre: "Duplicado",
        rol: "alumno",
      }),
    ).rejects.toThrow();

    await conn.db.insert(autorizacionesAcceso).values({
      email: "alumno1@iudex.test",
      rolAsignado: "alumno",
      estado: "invitado",
      creadoPor: teacher?.id,
    });

    await expect(
      conn.db.insert(autorizacionesAcceso).values({
        email: "alumno1@iudex.test",
        rolAsignado: "alumno",
        estado: "invitado",
      }),
    ).rejects.toThrow();
  });

  it("enforces unique RGPD consent per (perfil_id, version_politica)", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "alumno.rgpd@iudex.test",
        nombre: "Alumno RGPD",
        dni: "12345678A",
        rol: "alumno",
      })
      .returning();

    const studentId = student!.id;

    await conn.db.insert(consentimientosPrivacidad).values({
      perfilId: studentId,
      versionPolitica: "2026-01",
      finalidad: "analitica_pedagogica_y_seguridad",
      huellaEvidencia: "sha256:evidencia-demo",
    });

    await expect(
      conn.db.insert(consentimientosPrivacidad).values({
        perfilId: studentId,
        versionPolitica: "2026-01",
        finalidad: "duplicado",
        huellaEvidencia: "sha256:evidencia-demo-2",
      }),
    ).rejects.toThrow();
  });

  it("enforces single active study session per user via partial unique index", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "alumno.sesion@iudex.test",
        nombre: "Alumno Sesión",
        rol: "alumno",
      })
      .returning();

    const studentId = student!.id;

    const [firstSession] = await conn.db
      .insert(sesionesEstudio)
      .values({
        perfilId: studentId,
        tokenHash: "hash-sesion-1",
        estado: "activa",
        ipHash: "ip-hash-1",
        uaHash: "ua-hash-1",
      })
      .returning();

    // A second simultaneous active session for the same user must fail in PostgreSQL.
    await expect(
      conn.db.insert(sesionesEstudio).values({
        perfilId: studentId,
        tokenHash: "hash-sesion-2",
        estado: "activa",
        ipHash: "ip-hash-2",
        uaHash: "ua-hash-2",
      }),
    ).rejects.toThrow();

    // Marking the first session superseded allows opening a new active session.
    await conn.db
      .update(sesionesEstudio)
      .set({ estado: "sustituida", finEfectivoEn: new Date() })
      .where(eq(sesionesEstudio.id, firstSession!.id));

    const [secondSession] = await conn.db
      .insert(sesionesEstudio)
      .values({
        perfilId: studentId,
        tokenHash: "hash-sesion-2",
        estado: "activa",
        ipHash: "ip-hash-2",
        uaHash: "ua-hash-2",
      })
      .returning();

    expect(secondSession?.estado).toBe("activa");
  });

  it("persists minimized security audit events linked to a profile", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "alumno.audit@iudex.test",
        nombre: "Alumno Audit",
        rol: "alumno",
      })
      .returning();

    const [event] = await conn.db
      .insert(eventosAuditoria)
      .values({
        perfilId: student!.id,
        tipoEvento: "session_superseded",
        recurso: "/api/sesiones/iniciar",
        ipHash: "salted-ip-hash",
        uaHash: "salted-ua-hash",
        metadatos: { reason: "new_login" },
      })
      .returning();

    expect(event?.tipoEvento).toBe("session_superseded");
    expect(event?.metadatos).toEqual({ reason: "new_login" });
  });
});
