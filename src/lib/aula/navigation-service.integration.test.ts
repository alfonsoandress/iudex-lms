import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type DatabaseConnection } from "@/db/client";
import { runMigrations } from "@/db/migrate";
import type { ActorContext } from "@/db/repositories/types";
import { bloques, materiales, subtemas, temas } from "@/db/schema/curriculum";
import { getAuthorizedNavigationTree } from "./navigation-service";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_test";

describe("M3.1 curriculum navigation tree (PostgreSQL 16 integration)", () => {
  let conn: DatabaseConnection;

  beforeAll(async () => {
    await runMigrations(TEST_DATABASE_URL);
    conn = createDb(TEST_DATABASE_URL);
  });

  beforeEach(async () => {
    await conn.db.delete(materiales);
    await conn.db.delete(subtemas);
    await conn.db.delete(temas);
    await conn.db.delete(bloques);
  });

  afterAll(async () => {
    await conn.pool.end();
  });

  it("builds nested tree with disponible/proximo states, hides borrador/bloqueado, and never leaks storage keys", async () => {
    const now = new Date("2026-06-15T08:00:00+02:00");
    const past = new Date("2026-06-14T08:00:00+02:00");
    const future = new Date("2026-06-20T08:00:00+02:00");

    const [bloque] = await conn.db
      .insert(bloques)
      .values({ slug: "org-jud", tituloVisible: "Organización Judicial", orden: 1 })
      .returning();
    const [tema] = await conn.db
      .insert(temas)
      .values({
        bloqueId: bloque!.id,
        slug: "tema-01",
        numeroTema: 1,
        tituloVisible: "Tema 1. Constitución",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();
    const [subtema] = await conn.db
      .insert(subtemas)
      .values({
        temaId: tema!.id,
        slug: "ap-01",
        tituloVisible: "Apartado 1",
        orden: 1,
        estadoVisibilidad: "publicado",
      })
      .returning();

    await conn.db.insert(materiales).values([
      {
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org/t1/disponible.pdf",
        tituloVisible: "PDF Disponible",
        nombreDescarga: "PDF Disponible.pdf",
        estadoVisibilidad: "publicado",
        fechaPublicacion: past,
      },
      {
        subtemaId: subtema!.id,
        tipo: "video_hls",
        claveAlmacenamiento: "org/t1/proximo/index.m3u8",
        tituloVisible: "Vídeo Próximo",
        nombreDescarga: "video.m3u8",
        estadoVisibilidad: "publicado",
        fechaPublicacion: future,
      },
      {
        subtemaId: subtema!.id,
        tipo: "pdf",
        claveAlmacenamiento: "org/t1/borrador.pdf",
        tituloVisible: "PDF Borrador",
        nombreDescarga: "borrador.pdf",
        estadoVisibilidad: "borrador",
      },
    ]);

    const student: ActorContext = {
      perfilId: "00000000-0000-0000-0000-000000000001",
      rol: "alumno",
      activo: true,
      politicaAceptada: true,
    };

    const tree = await getAuthorizedNavigationTree(conn.db, student, now);
    expect(tree).toHaveLength(1);
    const mats = tree[0]?.temas[0]?.subtemas[0]?.materiales ?? [];
    expect(mats).toHaveLength(2);
    expect(mats[0]?.estadoAcceso).toBe("disponible");
    expect(mats[1]?.estadoAcceso).toBe("proximo");
    expect(mats[1]?.fechaPublicacionMadrid).toContain("08:00");
    expect("claveAlmacenamiento" in (mats[0] ?? {})).toBe(false);
  });
});
