import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import {
  AuthorizationError,
  listVisibleMaterialsForActor,
} from "@/db/repositories";
import {
  consentimientosPrivacidad,
  eventosAuditoria,
  perfiles,
} from "@/db/schema/identity";
import {
  acceptPrivacyPolicy,
  CURRENT_PRIVACY_POLICY_VERSION,
} from "./rgpd-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M2.4 RGPD consent transactional service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(eventosAuditoria);
    await conn.db.delete(consentimientosPrivacidad);
    await conn.db.delete(perfiles);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("blocks access before consent, persists idempotently on acceptance, and unlocks portal queries", async () => {
    const [student] = await conn.db
      .insert(perfiles)
      .values({
        email: "rgpd.test@iudex.test",
        nombre: "Alumno Sin RGPD",
        rol: "alumno",
        activo: true,
        politicaAceptada: false,
      })
      .returning();

    const studentId = student!.id;

    // Before accepting RGPD, student repository access must be blocked.
    await expect(
      listVisibleMaterialsForActor(conn.db, {
        perfilId: studentId,
        rol: "alumno",
        activo: true,
        politicaAceptada: false,
      }),
    ).rejects.toThrow(AuthorizationError);

    // Accept twice to confirm transaction idempotency.
    const first = await acceptPrivacyPolicy(conn.db, {
      perfilId: studentId,
      ipHash: "ip-hash-rgpd",
      uaHash: "ua-hash-rgpd",
    });
    const second = await acceptPrivacyPolicy(conn.db, {
      perfilId: studentId,
      ipHash: "ip-hash-rgpd",
      uaHash: "ua-hash-rgpd",
    });

    expect(first.version).toBe(CURRENT_PRIVACY_POLICY_VERSION);
    expect(second.version).toBe(CURRENT_PRIVACY_POLICY_VERSION);

    const [updatedProfile] = await conn.db
      .select()
      .from(perfiles)
      .where(eq(perfiles.id, studentId));
    expect(updatedProfile?.politicaAceptada).toBe(true);
    expect(updatedProfile?.politicaVersionAceptada).toBe(
      CURRENT_PRIVACY_POLICY_VERSION,
    );

    const consents = await conn.db
      .select()
      .from(consentimientosPrivacidad)
      .where(eq(consentimientosPrivacidad.perfilId, studentId));
    expect(consents).toHaveLength(1);

    // After acceptance, student repository access is unlocked.
    const materials = await listVisibleMaterialsForActor(conn.db, {
      perfilId: studentId,
      rol: "alumno",
      activo: true,
      politicaAceptada: updatedProfile!.politicaAceptada,
    });
    expect(Array.isArray(materials)).toBe(true);
  });
});
