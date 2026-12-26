import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import {
  autorizacionesAcceso,
  eventosAuditoria,
  perfiles,
  sesionesEstudio,
} from "@/db/schema/identity";
import { authorizeWhitelistedLogin } from "./whitelist-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M2.2 whitelist login authorization (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(eventosAuditoria);
    await conn.db.delete(sesionesEstudio);
    await conn.db.delete(autorizacionesAcceso);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("denies unregistered and revoked emails without creating sessions and logs audit events", async () => {
    await conn.db.insert(autorizacionesAcceso).values({
      email: "revocado@iudex.test",
      rolAsignado: "alumno",
      estado: "revocado",
    });

    const unknownResult = await authorizeWhitelistedLogin(conn.db, {
      email: "desconocido@gmail.com",
      displayName: "Desconocido",
      ipHash: "ip-1",
      uaHash: "ua-1",
    });
    expect(unknownResult).toEqual({ authorized: false });

    const revokedResult = await authorizeWhitelistedLogin(conn.db, {
      email: "REVOCADO@iudex.test",
      displayName: "Revocado",
      ipHash: "ip-2",
      uaHash: "ua-2",
    });
    expect(revokedResult).toEqual({ authorized: false });

    const sessions = await conn.db.select().from(sesionesEstudio);
    expect(sessions).toHaveLength(0);

    const audits = await conn.db.select().from(eventosAuditoria);
    expect(audits).toHaveLength(2);
    expect(audits.every((a) => a.tipoEvento === "auth_denied_whitelist")).toBe(true);
  });

  it("provisions invited student on first login, activates whitelist, and routes to /aula", async () => {
    await conn.db.insert(autorizacionesAcceso).values({
      email: "nuevo.opositor@iudex.test",
      rolAsignado: "alumno",
      estado: "invitado",
    });

    const result = await authorizeWhitelistedLogin(conn.db, {
      email: "Nuevo.Opositor@iudex.test ",
      displayName: "María Opositora",
      ipHash: "ip-3",
      uaHash: "ua-3",
    });

    expect(result.authorized).toBe(true);
    if (!result.authorized) return;

    expect(result.rol).toBe("alumno");
    expect(result.destination).toBe("/aula");
    expect(result.rawToken.length).toBeGreaterThan(20);

    const [whitelist] = await conn.db
      .select()
      .from(autorizacionesAcceso)
      .where(eq(autorizacionesAcceso.email, "nuevo.opositor@iudex.test"));

    expect(whitelist?.estado).toBe("activo");
    expect(whitelist?.perfilId).toBe(result.perfilId);
  });

  it("routes active teachers to /profesor", async () => {
    const [teacher] = await conn.db
      .insert(perfiles)
      .values({
        email: "docente@iudex.test",
        nombre: "Profesor IUDEX",
        rol: "profesor",
        activo: true,
        politicaAceptada: true,
      })
      .returning();

    await conn.db.insert(autorizacionesAcceso).values({
      email: "docente@iudex.test",
      rolAsignado: "profesor",
      estado: "activo",
      perfilId: teacher!.id,
    });

    const result = await authorizeWhitelistedLogin(conn.db, {
      email: "docente@iudex.test",
      displayName: "Profesor IUDEX",
      ipHash: "ip-4",
      uaHash: "ua-4",
    });

    expect(result.authorized).toBe(true);
    if (!result.authorized) return;

    expect(result.rol).toBe("profesor");
    expect(result.destination).toBe("/profesor");
  });
});
