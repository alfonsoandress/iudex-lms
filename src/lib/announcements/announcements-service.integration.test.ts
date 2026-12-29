import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { perfiles } from "@/db/schema/identity";
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncementFileForDelivery,
  listAnnouncements,
  registerUploadedAnnouncementFile,
  updateAnnouncement,
} from "./announcements-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("announcements-service (PostgreSQL 16 integration)", () => {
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
          email: `avisos-prof-${suffix}@example.com`,
          nombre: "Docente Tablón",
          rol: "profesor",
          activo: true,
          politicaAceptada: true,
        },
        {
          email: `avisos-alum-${suffix}@example.com`,
          nombre: "Alumno Tablón",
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

  it("enforces teacher-only writes, links inline images & attachments, sanitizes HTML, and supports edit/delete cleanup", async () => {
    // 1. Student cannot create or upload
    await expect(
      createAnnouncement(conn.db, student, {
        titulo: "Intento alumno",
        contenidoHtml: "<p>Hola</p>",
      }),
    ).rejects.toThrow("Teacher role required");

    await expect(
      registerUploadedAnnouncementFile(conn.db, student, {
        tipoUso: "adjunto",
        nombreOriginal: "doc.pdf",
        mimeType: "application/pdf",
        tamanoBytes: 100,
        claveAlmacenamiento: "avisos/fake.pdf",
      }),
    ).rejects.toThrow("Teacher role required");

    // 2. Teacher uploads inline image + PDF attachment (draft state)
    const imgFile = await registerUploadedAnnouncementFile(conn.db, teacher, {
      tipoUso: "imagen_inline",
      nombreOriginal: "esquema.png",
      mimeType: "image/png",
      tamanoBytes: 2048,
      claveAlmacenamiento: `avisos/img-${Date.now()}.png`,
    });

    const pdfFile = await registerUploadedAnnouncementFile(conn.db, teacher, {
      tipoUso: "adjunto",
      nombreOriginal: "boletin.pdf",
      mimeType: "application/pdf",
      tamanoBytes: 4096,
      claveAlmacenamiento: `avisos/doc-${Date.now()}.pdf`,
    });

    // Unattached draft file cannot be accessed by students
    expect(
      await getAnnouncementFileForDelivery(conn.db, student, imgFile.id),
    ).toBeNull();
    expect(
      await getAnnouncementFileForDelivery(conn.db, teacher, imgFile.id),
    ).not.toBeNull();

    // 3. Teacher publishes announcement referencing inline image + attachment + XSS payload
    const created = await createAnnouncement(conn.db, teacher, {
      titulo: "Aviso de prueba del curso",
      contenidoHtml: `<h2>Novedad</h2><p><strong>Importante</strong> <script>alert(1)</script></p><img src="${imgFile.url}" alt="Esquema" />`,
      adjuntoIds: [pdfFile.id],
    });

    expect(created.titulo).toBe("Aviso de prueba del curso");
    expect(created.contenidoHtml).toContain("<h2>Novedad</h2>");
    expect(created.contenidoHtml).not.toContain("<script");
    expect(created.adjuntos).toHaveLength(1);
    expect(created.adjuntos[0]?.nombreOriginal).toBe("boletin.pdf");

    // 4. Student can now read the announcement and access both linked files
    const studentList = await listAnnouncements(conn.db, student);
    expect(studentList.some((a) => a.id === created.id)).toBe(true);
    expect(
      await getAnnouncementFileForDelivery(conn.db, student, imgFile.id),
    ).not.toBeNull();
    expect(
      await getAnnouncementFileForDelivery(conn.db, student, pdfFile.id),
    ).not.toBeNull();

    // 5. Student cannot edit or delete
    await expect(
      updateAnnouncement(conn.db, student, {
        avisoId: created.id,
        titulo: "Hack",
        contenidoHtml: "<p>Hack</p>",
      }),
    ).rejects.toThrow("Teacher role required");

    await expect(
      deleteAnnouncement(conn.db, student, created.id),
    ).rejects.toThrow("Teacher role required");

    // 6. Teacher edits announcement, removing attachment -> returns removed storage key
    const updated = await updateAnnouncement(conn.db, teacher, {
      avisoId: created.id,
      titulo: "Aviso editado",
      contenidoHtml: `<p>Texto actualizado</p><img src="${imgFile.url}" alt="Esquema" />`,
      adjuntoIds: [],
    });

    expect(updated).not.toBeNull();
    expect(updated!.aviso.titulo).toBe("Aviso editado");
    expect(updated!.aviso.adjuntos).toHaveLength(0);
    expect(updated!.removedStorageKeys).toHaveLength(1);

    // 7. Teacher deletes announcement -> returns remaining inline image storage key
    const deleted = await deleteAnnouncement(conn.db, teacher, created.id);
    expect(deleted.deleted).toBe(true);
    expect(deleted.removedStorageKeys).toHaveLength(1);

    const afterDelete = await listAnnouncements(conn.db, student);
    expect(afterDelete.some((a) => a.id === created.id)).toBe(false);
  });
});
