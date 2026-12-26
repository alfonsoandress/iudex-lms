import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { bloques, materiales, subtemas, temas } from "../src/db/schema/curriculum";

const DEFAULT_DB_URL =
  process.env.DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_dev";

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "item";
}

function extractTopicNumber(name: string): number | null {
  const match = name.match(/\btema\s*(\d+)\b/i);
  return match ? Number.parseInt(match[1] ?? "", 10) : null;
}

function sortNaturally(a: string, b: string): number {
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
}

async function listDirs(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort(sortNaturally);
}

async function listFiles(dirPath: string): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  return entries
    .filter(
      (e) =>
        e.isFile() &&
        !e.name.startsWith(".") &&
        /\.(pdf|mp4)$/i.test(e.name),
    )
    .map((e) => e.name)
    .sort(sortNaturally);
}

/**
 * Generic local media indexer: scans a directory structured as
 * Bloque / Tema / Subcarpeta / archivo.{pdf,mp4} (or Bloque / Subcarpeta / archivo)
 * and registers relative storage keys in PostgreSQL without copying binary files.
 */
async function indexLocalMedia(sourceDir: string, resetCurriculum: boolean) {
  const absSource = path.resolve(sourceDir);
  await runMigrations(DEFAULT_DB_URL);
  const { pool, db } = createDb(DEFAULT_DB_URL);

  try {
    if (resetCurriculum) {
      await db.delete(materiales);
      await db.delete(subtemas);
      await db.delete(temas);
      await db.delete(bloques);
    }

    const bloqueNames = await listDirs(absSource);
    let totalFiles = 0;
    let firstTemaPublished = false;

    for (let bIdx = 0; bIdx < bloqueNames.length; bIdx += 1) {
      const bloqueName = bloqueNames[bIdx]!;
      const bloquePath = path.join(absSource, bloqueName);
      const bloqueSlug = slugify(bloqueName);

      await db
        .insert(bloques)
        .values({
          slug: bloqueSlug,
          tituloVisible: bloqueName,
          orden: bIdx + 1,
        })
        .onConflictDoNothing({ target: bloques.slug });

      const [bloqueRow] = await db
        .select()
        .from(bloques)
        .where(eq(bloques.slug, bloqueSlug))
        .limit(1);
      if (!bloqueRow) continue;

      const level2Dirs = await listDirs(bloquePath);
      const level2Files = await listFiles(bloquePath);

      // Handle files directly under a Bloque if any exist.
      if (level2Files.length > 0) {
        const temaSlug = "general";
        await db
          .insert(temas)
          .values({
            bloqueId: bloqueRow.id,
            slug: temaSlug,
            tituloVisible: "General",
            orden: 0,
            estadoVisibilidad: "publicado",
          })
          .onConflictDoNothing({ target: [temas.bloqueId, temas.slug] });

        const [temaRow] = await db
          .select()
          .from(temas)
          .where(and(eq(temas.bloqueId, bloqueRow.id), eq(temas.slug, temaSlug)))
          .limit(1);

        if (temaRow) {
          await db
            .insert(subtemas)
            .values({
              temaId: temaRow.id,
              slug: "archivos",
              tituloVisible: "Archivos",
              orden: 1,
              estadoVisibilidad: "publicado",
            })
            .onConflictDoNothing({ target: [subtemas.temaId, subtemas.slug] });

          const [subRow] = await db
            .select()
            .from(subtemas)
            .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, "archivos")))
            .limit(1);

          if (subRow) {
            for (const fileName of level2Files) {
              const relKey = path
                .relative(absSource, path.join(bloquePath, fileName))
                .split(path.sep)
                .join("/");
              const fileStat = await stat(path.join(bloquePath, fileName));
              const isMp4 = fileName.toLowerCase().endsWith(".mp4");
              await db
                .insert(materiales)
                .values({
                  subtemaId: subRow.id,
                  tipo: isMp4 ? "video_hls" : "pdf",
                  claveAlmacenamiento: relKey,
                  tituloVisible: fileName.replace(/\.(pdf|mp4)$/i, ""),
                  nombreDescarga: fileName,
                  tamanoBytes: fileStat.size,
                  estadoVisibilidad: "bloqueado",
                })
                .onConflictDoNothing({ target: materiales.claveAlmacenamiento });
              totalFiles += 1;
            }
          }
        }
      }

      for (let tIdx = 0; tIdx < level2Dirs.length; tIdx += 1) {
        const temaName = level2Dirs[tIdx]!;
        const temaPath = path.join(bloquePath, temaName);
        const temaSlug = slugify(temaName);

        await db
          .insert(temas)
          .values({
            bloqueId: bloqueRow.id,
            slug: temaSlug,
            numeroTema: extractTopicNumber(temaName),
            tituloVisible: temaName,
            orden: tIdx + 1,
            estadoVisibilidad: "publicado",
          })
          .onConflictDoNothing({ target: [temas.bloqueId, temas.slug] });

        const [temaRow] = await db
          .select()
          .from(temas)
          .where(and(eq(temas.bloqueId, bloqueRow.id), eq(temas.slug, temaSlug)))
          .limit(1);
        if (!temaRow) continue;

        const level3Dirs = await listDirs(temaPath);
        const level3Files = await listFiles(temaPath);
        const publishThisTema = !firstTemaPublished;
        if (level3Dirs.length > 0 || level3Files.length > 0) {
          firstTemaPublished = true;
        }

        const subFolders =
          level3Dirs.length > 0
            ? level3Dirs.map((name) => ({ name, dir: path.join(temaPath, name) }))
            : level3Files.length > 0
              ? [{ name: "Documentos", dir: temaPath }]
              : [];

        for (let sIdx = 0; sIdx < subFolders.length; sIdx += 1) {
          const sub = subFolders[sIdx]!;
          const subSlug = slugify(sub.name);
          await db
            .insert(subtemas)
            .values({
              temaId: temaRow.id,
              slug: subSlug,
              tituloVisible: sub.name,
              orden: sIdx + 1,
              estadoVisibilidad: "publicado",
            })
            .onConflictDoNothing({ target: [subtemas.temaId, subtemas.slug] });

          const [subRow] = await db
            .select()
            .from(subtemas)
            .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, subSlug)))
            .limit(1);
          if (!subRow) continue;

          const files = await listFiles(sub.dir);
          for (const fileName of files) {
            const fullPath = path.join(sub.dir, fileName);
            const relKey = path
              .relative(absSource, fullPath)
              .split(path.sep)
              .join("/");
            const fileStat = await stat(fullPath);
            const isMp4 = fileName.toLowerCase().endsWith(".mp4");

            await db
              .insert(materiales)
              .values({
                subtemaId: subRow.id,
                tipo: isMp4 ? "video_hls" : "pdf",
                claveAlmacenamiento: relKey,
                tituloVisible: fileName.replace(/\.(pdf|mp4)$/i, ""),
                nombreDescarga: fileName,
                tamanoBytes: fileStat.size,
                estadoVisibilidad: publishThisTema ? "publicado" : "bloqueado",
                fechaPublicacion: publishThisTema ? new Date() : null,
              })
              .onConflictDoNothing({ target: materiales.claveAlmacenamiento });
            totalFiles += 1;
          }
        }
      }
    }

    console.log(
      `[index-local-media] Indexed ${bloqueNames.length} bloques and ${totalFiles} files from ${absSource}`,
    );
  } finally {
    await pool.end();
  }
}

const dirArgIndex = process.argv.indexOf("--dir");
const sourceDir =
  (dirArgIndex !== -1 ? process.argv[dirArgIndex + 1] : undefined) ??
  process.env.MEDIA_ROOT_PATH;

if (!sourceDir) {
  console.error("Usage: pnpm tsx scripts/index-local-media.ts --dir /path/to/media [--reset]");
  process.exit(1);
}

const resetFlag = process.argv.includes("--reset");
void indexLocalMedia(sourceDir, resetFlag);
