import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import { bloques, subtemas, temas } from "@/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "@/db/schema/evaluation";
import { perfiles } from "@/db/schema/identity";
import {
  getTeacherFileExplorerTree,
  setMaterialsVisibilityBatch,
} from "@/lib/admin/explorer-service";
import { setStudentCourseEnrollments } from "@/lib/aula/enrollment-service";
import { getAuthorizedNavigationTree } from "@/lib/aula/navigation-service";
import { startOrResumeEvaluationSession } from "@/lib/evaluation/evaluation-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("Explorer Formularios visibility & enrollment integration", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("shows Formularios inside Explorer, toggles visibility atomically, and enforces course enrollment", async () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 10_000)}`;
    const ordenBase = 500_000 + Math.floor(Math.random() * 400_000);

    const [teacher] = await conn.db
      .insert(perfiles)
      .values({
        email: `profe-form-${suffix}@iudex.test`,
        nombre: "Profesor Test",
        rol: "profesor",
        activo: true,
        politicaAceptada: true,
      })
      .returning();

    const [auxilioStudent] = await conn.db
      .insert(perfiles)
      .values({
        email: `auxilio-form-${suffix}@iudex.test`,
        nombre: "Alumno Auxilio",
        rol: "alumno",
        activo: true,
        politicaAceptada: true,
      })
      .returning();

    const [orgBloque] = await conn.db
      .insert(bloques)
      .values({
        slug: `org-form-${suffix}`,
        tituloVisible: "Organización Judicial",
        orden: ordenBase,
      })
      .returning();

    const [infoBloque] = await conn.db
      .insert(bloques)
      .values({
        slug: `info-form-${suffix}`,
        tituloVisible: "Informática",
        orden: ordenBase + 1,
      })
      .returning();

    const [temaInfo] = await conn.db
      .insert(temas)
      .values({
        bloqueId: infoBloque!.id,
        slug: `tema-32-${suffix}`,
        numeroTema: 32,
        tituloVisible: "Tema 32",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [subForm] = await conn.db
      .insert(subtemas)
      .values({
        temaId: temaInfo!.id,
        slug: "formularios",
        tituloVisible: "Formularios",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();

    const [ev] = await conn.db
      .insert(evaluaciones)
      .values({
        bloqueId: infoBloque!.id,
        subtemaId: subForm!.id,
        slug: `informatica-tema-32-test-a-${suffix}`,
        tipo: "test_tema",
        tituloVisible: "Test A - Tema Completo",
        estadoVisibilidad: "bloqueado",
      })
      .returning();

    const [q] = await conn.db
      .insert(preguntas)
      .values({
        evaluacionId: ev!.id,
        orden: 1,
        enunciado: "¿Qué es la CPU?",
      })
      .returning();

    await conn.db.insert(opcionesRespuesta).values([
      {
        preguntaId: q!.id,
        orden: 1,
        texto: "Unidad Central de Proceso",
        esCorrecta: true,
      },
      { preguntaId: q!.id, orden: 2, texto: "Memoria externa", esCorrecta: false },
    ]);

    const teacherActor = {
      perfilId: teacher!.id,
      rol: "profesor" as const,
      activo: true,
      politicaAceptada: true,
    };
    const studentActor = {
      perfilId: auxilioStudent!.id,
      rol: "alumno" as const,
      activo: true,
      politicaAceptada: true,
    };

    // 1. Teacher sees the blocked Formulario with its question count
    const teacherTree = await getTeacherFileExplorerTree(conn.db, teacherActor);
    const infoNode = teacherTree.find((b) => b.id === infoBloque!.id);
    const formItem = infoNode?.temas[0]?.subtemas[0]?.archivos[0];
    expect(formItem).toMatchObject({
      id: ev!.id,
      tipo: "formulario",
      tituloVisible: "Test A - Tema Completo",
      visible: false,
      totalPreguntas: 1,
    });

    // 2. While blocked, student cannot see it in navigation
    const hiddenNav = await getAuthorizedNavigationTree(conn.db, studentActor);
    const hiddenInfo = hiddenNav.find((b) => b.id === infoBloque!.id);
    expect(hiddenInfo?.temas[0]?.subtemas[0]?.evaluaciones).toHaveLength(0);

    // 3. Teacher publishes the Formulario via batch visibility endpoint
    const toggleRes = await setMaterialsVisibilityBatch(conn.db, teacherActor, {
      evaluacionIds: [ev!.id],
      visible: true,
    });
    expect(toggleRes.updatedCount).toBe(1);

    // 4. Enrolled (unrestricted) student now sees it and can start a session
    const visibleNav = await getAuthorizedNavigationTree(conn.db, studentActor);
    const visibleInfo = visibleNav.find((b) => b.id === infoBloque!.id);
    expect(visibleInfo?.temas[0]?.subtemas[0]?.evaluaciones).toHaveLength(1);
    expect(
      visibleInfo?.temas[0]?.subtemas[0]?.evaluaciones[0]?.totalPreguntas,
    ).toBe(1);

    const started = await startOrResumeEvaluationSession(conn.db, studentActor, {
      evaluacionId: ev!.id,
      ipHash: "ip-hash",
      uaHash: "ua-hash",
    });
    expect(started.status).toBe("started");

    // 5. Restrict student to Organización Judicial only -> Informática Formulario is blocked
    await setStudentCourseEnrollments(conn.db, teacherActor, {
      perfilId: auxilioStudent!.id,
      bloqueIds: [orgBloque!.id],
    });

    const restrictedNav = await getAuthorizedNavigationTree(conn.db, studentActor);
    expect(restrictedNav.some((b) => b.id === infoBloque!.id)).toBe(false);

    const blockedStart = await startOrResumeEvaluationSession(
      conn.db,
      studentActor,
      {
        evaluacionId: ev!.id,
        ipHash: "ip-hash",
        uaHash: "ua-hash",
      },
    );
    expect(blockedStart.status).toBe("not_found_or_locked");
  });
});
