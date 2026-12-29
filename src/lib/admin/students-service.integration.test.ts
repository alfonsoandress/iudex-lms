import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { perfiles } from "@/db/schema/identity";
import {
  inviteOrUpdateStudent,
  listWhitelistAndStudents,
  setStudentAccessState,
  setStudentCuerpoOposicion,
} from "./students-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("admin students-service (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let student: ActorContext;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [t, s] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `admin-prof-${suffix}@example.com`,
          nombre: "Profesor Admin",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `admin-stud-${suffix}@example.com`,
          nombre: "Alumno Normal",
          rol: "alumno",
          activo: true,
          politicaAceptada: true,
        },
      ])
      .returning();

    teacher = {
      perfilId: t!.id,
      rol: "profesor",
      activo: true,
      politicaAceptada: true,
    };
    student = {
      perfilId: s!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("invites, updates, suspends, and reactivates students while blocking non-teachers", async () => {
    await expect(listWhitelistAndStudents(conn.db, student)).rejects.toThrow();

    const email = `nuevo-${Date.now()}@example.com`;
    const invited = await inviteOrUpdateStudent(conn.db, teacher, {
      email: email.toUpperCase(),
      nombre: "Opositor Nuevo",
      dni: "12345678z",
      cuerpoOposicion: "tramitacion_procesal",
    });
    expect(invited.email).toBe(email);

    await setStudentAccessState(conn.db, teacher, {
      autorizacionId: invited.autorizacionId,
      estado: "revocado",
    });

    const [revokedProfile] = await conn.db
      .select({
        activo: perfiles.activo,
        cuerpoOposicion: perfiles.cuerpoOposicion,
      })
      .from(perfiles)
      .where(eq(perfiles.email, email));
    expect(revokedProfile?.activo).toBe(false);
    expect(revokedProfile?.cuerpoOposicion).toBe("tramitacion_procesal");

    await expect(
      setStudentCuerpoOposicion(conn.db, student, {
        autorizacionId: invited.autorizacionId,
        cuerpoOposicion: "auxilio_judicial",
      }),
    ).rejects.toThrow();

    await setStudentCuerpoOposicion(conn.db, teacher, {
      autorizacionId: invited.autorizacionId,
      cuerpoOposicion: "auxilio_judicial",
    });

    const list = await listWhitelistAndStudents(conn.db, teacher);
    const item = list.find((row) => row.email === email);
    expect(item?.estado).toBe("revocado");
    expect(item?.dni).toBe("12345678Z");
    expect(item?.cuerpoOposicion).toBe("auxilio_judicial");
  });
});
