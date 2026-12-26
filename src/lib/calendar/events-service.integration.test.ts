import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { perfiles } from "@/db/schema/identity";
import {
  getTeacherFileExplorerTree,
  setMaterialsVisibilityBatch,
} from "@/lib/admin/explorer-service";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarEvents,
  sanitizeEventLink,
} from "./events-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("calendar events & teacher file explorer (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;
  let teacher: ActorContext;
  let student: ActorContext;
  let materialId: string;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
    const suffix = Date.now().toString();

    const [t, s] = await conn.db
      .insert(perfiles)
      .values([
        {
          email: `cal-prof-${suffix}@example.com`,
          nombre: "Profesor Calendario",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `cal-stud-${suffix}@example.com`,
          nombre: "Alumno Calendario",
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

    const [bloque] = await conn.db
      .insert(bloques)
      .values({
        slug: `exp-blk-${suffix}`,
        tituloVisible: "Organización Judicial",
        orden: 88,
      })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({
        bloqueId: bloque!.id,
        slug: `exp-t-${suffix}`,
        numeroTema: 1,
        tituloVisible: "Tema 1",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();
    const [sub] = await conn.db
      .insert(subtemas)
      .values({
        temaId: tema!.id,
        slug: `exp-st-${suffix}`,
        tituloVisible: "Temario",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();
    const [mat] = await conn.db
      .insert(materiales)
      .values({
        subtemaId: sub!.id,
        tipo: "pdf",
        claveAlmacenamiento: `org/exp-${suffix}.pdf`,
        tituloVisible: "Tema 1 — Constitución",
        nombreDescarga: "Tema-01.pdf",
        estadoVisibilidad: "bloqueado",
      })
      .returning();

    materialId = mat!.id;
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("allows only teachers to create/delete calendar events while students can read them", async () => {
    expect(sanitizeEventLink("javascript:alert(1)")).toBeNull();
    expect(sanitizeEventLink("https://meet.google.com/abc-defg-hij")).toBe(
      "https://meet.google.com/abc-defg-hij",
    );

    await expect(
      createCalendarEvent(conn.db, student, {
        titulo: "Intento alumno",
        curso: "General",
        fechaInicio: new Date(),
      }),
    ).rejects.toThrow();

    const created = await createCalendarEvent(conn.db, teacher, {
      titulo: "Clase en directo — Tema 1",
      descripcion: "Repaso artículos 1 a 55 CE",
      curso: "Organización Judicial",
      fechaInicio: new Date("2026-12-28T18:00:00Z"),
      fechaFin: new Date("2026-12-28T19:30:00Z"),
      enlace: "https://meet.google.com/abc-defg-hij",
    });

    const studentEvents = await listCalendarEvents(conn.db, student);
    const found = studentEvents.find((e) => e.id === created.id);
    expect(found?.titulo).toBe("Clase en directo — Tema 1");
    expect(found?.curso).toBe("Organización Judicial");
    expect(found?.enlace).toBe("https://meet.google.com/abc-defg-hij");

    await expect(
      deleteCalendarEvent(conn.db, student, created.id),
    ).rejects.toThrow();

    const del = await deleteCalendarEvent(conn.db, teacher, created.id);
    expect(del.deleted).toBe(true);
  });

  it("shows all files in teacher explorer and toggles visibility in batch", async () => {
    await expect(getTeacherFileExplorerTree(conn.db, student)).rejects.toThrow();

    const before = await getTeacherFileExplorerTree(conn.db, teacher);
    const fileBefore = before
      .flatMap((b) => b.temas.flatMap((t) => t.subtemas.flatMap((s) => s.archivos)))
      .find((f) => f.id === materialId);
    expect(fileBefore?.visible).toBe(false);

    const toggled = await setMaterialsVisibilityBatch(conn.db, teacher, {
      materialIds: [materialId],
      visible: true,
    });
    expect(toggled.updatedCount).toBe(1);

    const after = await getTeacherFileExplorerTree(conn.db, teacher);
    const fileAfter = after
      .flatMap((b) => b.temas.flatMap((t) => t.subtemas.flatMap((s) => s.archivos)))
      .find((f) => f.id === materialId);
    expect(fileAfter?.visible).toBe(true);
  });
});
