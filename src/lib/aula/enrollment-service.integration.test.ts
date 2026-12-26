import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { getAuthorizedMaterialForDelivery } from "@/db/repositories/materials";
import type { ActorContext } from "@/db/repositories/types";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { perfiles } from "@/db/schema/identity";
import {
  canStudentAccessBloque,
  setStudentCourseEnrollments,
} from "./enrollment-service";
import { getAuthorizedNavigationTree } from "./navigation-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("Moodle-style per-course/bloque enrollment (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let auxilioStudent: ActorContext;
  let orgBloqueId: string;
  let infBloqueId: string;
  let orgPdfId: string;
  let infPdfId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [t, s] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `enr-prof-${suffix}@example.com`,
          nombre: "Profesor Matrícula",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `enr-auxilio-${suffix}@example.com`,
          nombre: "Alumno Auxilio",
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
    auxilioStudent = {
      perfilId: s!.id,
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const [orgBloque, infBloque] = await conn.db
      .insert(bloques)
      .values([
        {
          slug: `enr-org-${suffix}`,
          tituloVisible: "Organización Judicial",
          orden: 201,
        },
        {
          slug: `enr-inf-${suffix}`,
          tituloVisible: "Informática",
          orden: 202,
        },
      ])
      .returning();

    orgBloqueId = orgBloque!.id;
    infBloqueId = infBloque!.id;

    const [orgTema, infTema] = await conn.db
      .insert(temas)
      .values([
        {
          bloqueId: orgBloqueId,
          slug: `t1-${suffix}`,
          tituloVisible: "Tema 1",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          bloqueId: infBloqueId,
          slug: `t32-${suffix}`,
          tituloVisible: "Tema 32",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    const [orgSub, infSub] = await conn.db
      .insert(subtemas)
      .values([
        {
          temaId: orgTema!.id,
          slug: "temario",
          tituloVisible: "Temario",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
        {
          temaId: infTema!.id,
          slug: "temario",
          tituloVisible: "Temario",
          orden: 1,
          estadoVisibilidad: "publicado",
        },
      ])
      .returning();

    const [orgMat, infMat] = await conn.db
      .insert(materiales)
      .values([
        {
          subtemaId: orgSub!.id,
          tipo: "pdf",
          claveAlmacenamiento: `enr-org-${suffix}.pdf`,
          tituloVisible: "Tema 1 Org",
          nombreDescarga: "Tema-1.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
        {
          subtemaId: infSub!.id,
          tipo: "pdf",
          claveAlmacenamiento: `enr-inf-${suffix}.pdf`,
          tituloVisible: "Tema 32 Informática",
          nombreDescarga: "Tema-32.pdf",
          estadoVisibilidad: "publicado",
          fechaPublicacion: new Date(Date.now() - 60_000),
        },
      ])
      .returning();

    orgPdfId = orgMat!.id;
    infPdfId = infMat!.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("restricts Auxilio student to enrolled bloques in both navigation and direct delivery", async () => {
    await expect(
      setStudentCourseEnrollments(conn.db, auxilioStudent, {
        perfilId: auxilioStudent.perfilId,
        bloqueIds: [infBloqueId],
      }),
    ).rejects.toThrow();

    await setStudentCourseEnrollments(conn.db, teacher, {
      perfilId: auxilioStudent.perfilId,
      bloqueIds: [orgBloqueId],
    });

    expect(
      await canStudentAccessBloque(conn.db, auxilioStudent.perfilId, orgBloqueId),
    ).toBe(true);
    expect(
      await canStudentAccessBloque(conn.db, auxilioStudent.perfilId, infBloqueId),
    ).toBe(false);

    const tree = await getAuthorizedNavigationTree(conn.db, auxilioStudent);
    expect(tree.some((b) => b.id === orgBloqueId)).toBe(true);
    expect(tree.some((b) => b.id === infBloqueId)).toBe(false);

    const allowedDelivery = await getAuthorizedMaterialForDelivery(
      conn.db,
      auxilioStudent,
      orgPdfId,
    );
    const blockedDelivery = await getAuthorizedMaterialForDelivery(
      conn.db,
      auxilioStudent,
      infPdfId,
    );

    expect(allowedDelivery?.id).toBe(orgPdfId);
    expect(blockedDelivery).toBeNull();
  });
});
