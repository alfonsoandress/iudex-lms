import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { bloques, materiales, subtemas, temas } from "../src/db/schema/curriculum";

interface CatalogMapEntry {
  canonicalKey: string;
  bloque: string;
  tema: string;
  subtema: string;
  tituloVisible: string;
  nombreDescarga: string;
  tipo: "pdf" | "video_hls" | "esquema" | "presentacion" | "preguntas_respuestas";
  sizeBytes?: number;
}

interface CatalogMapFile {
  version: number;
  entries: CatalogMapEntry[];
}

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

async function indexFromCatalogMap(
  mapFilePath: string,
  mediaRootDir: string,
  resetCurriculum: boolean,
) {
  const absMap = path.resolve(mapFilePath);
  const absMediaRoot = path.resolve(mediaRootDir);
  const raw = await readFile(absMap, "utf-8");
  const parsed = JSON.parse(raw) as CatalogMapFile;

  if (!Array.isArray(parsed.entries) || parsed.entries.length === 0) {
    throw new Error(`Catalog map at ${absMap} contains no entries.`);
  }

  // Verify every canonical file exists on disk before touching PostgreSQL.
  const verifiedSizes = new Map<string, number>();
  for (const entry of parsed.entries) {
    const absFile = path.resolve(absMediaRoot, entry.canonicalKey);
    if (!absFile.startsWith(absMediaRoot + path.sep)) {
      throw new Error(`Unsafe canonicalKey outside media root: ${entry.canonicalKey}`);
    }
    const fileStat = await stat(absFile);
    verifiedSizes.set(entry.canonicalKey, fileStat.size);
  }

  await runMigrations(DEFAULT_DB_URL);
  const { pool, db } = createDb(DEFAULT_DB_URL);

  try {
    if (resetCurriculum) {
      await db.delete(materiales);
      await db.delete(subtemas);
      await db.delete(temas);
      await db.delete(bloques);
    }

    let inserted = 0;
    let updated = 0;
    const seenBloques = new Set<string>();

    for (const entry of parsed.entries) {
      const bloqueName = entry.bloque.normalize("NFC");
      const temaName = entry.tema.normalize("NFC");
      const subtemaName = entry.subtema.normalize("NFC");
      const tituloVisible = entry.tituloVisible.normalize("NFC");
      const nombreDescarga = entry.nombreDescarga.normalize("NFC");

      const bloqueSlug = slugify(bloqueName);
      seenBloques.add(bloqueSlug);

      let [bloqueRow] = await db
        .select()
        .from(bloques)
        .where(eq(bloques.slug, bloqueSlug))
        .limit(1);

      if (!bloqueRow) {
        const [maxRow] = await db
          .select({ next: sql<number>`COALESCE(MAX(${bloques.orden}), 0) + 1` })
          .from(bloques);
        await db
          .insert(bloques)
          .values({
            slug: bloqueSlug,
            tituloVisible: bloqueName,
            orden: Number(maxRow?.next ?? 1),
          })
          .onConflictDoNothing({ target: bloques.slug });

        [bloqueRow] = await db
          .select()
          .from(bloques)
          .where(eq(bloques.slug, bloqueSlug))
          .limit(1);
      }
      if (!bloqueRow) continue;

      const temaSlug = slugify(temaName);
      let [temaRow] = await db
        .select()
        .from(temas)
        .where(and(eq(temas.bloqueId, bloqueRow.id), eq(temas.slug, temaSlug)))
        .limit(1);

      if (!temaRow) {
        const [maxTema] = await db
          .select({ next: sql<number>`COALESCE(MAX(${temas.orden}), 0) + 1` })
          .from(temas)
          .where(eq(temas.bloqueId, bloqueRow.id));
        await db
          .insert(temas)
          .values({
            bloqueId: bloqueRow.id,
            slug: temaSlug,
            numeroTema: extractTopicNumber(temaName),
            tituloVisible: temaName,
            orden: Number(maxTema?.next ?? 1),
            estadoVisibilidad: "publicado",
          })
          .onConflictDoNothing({ target: [temas.bloqueId, temas.slug] });

        [temaRow] = await db
          .select()
          .from(temas)
          .where(and(eq(temas.bloqueId, bloqueRow.id), eq(temas.slug, temaSlug)))
          .limit(1);
      }
      if (!temaRow) continue;

      const subSlug = slugify(subtemaName);
      let [subRow] = await db
        .select()
        .from(subtemas)
        .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, subSlug)))
        .limit(1);

      if (!subRow) {
        const [maxSub] = await db
          .select({ next: sql<number>`COALESCE(MAX(${subtemas.orden}), 0) + 1` })
          .from(subtemas)
          .where(eq(subtemas.temaId, temaRow.id));
        await db
          .insert(subtemas)
          .values({
            temaId: temaRow.id,
            slug: subSlug,
            tituloVisible: subtemaName,
            orden: Number(maxSub?.next ?? 1),
            estadoVisibilidad: "publicado",
          })
          .onConflictDoNothing({ target: [subtemas.temaId, subtemas.slug] });

        [subRow] = await db
          .select()
          .from(subtemas)
          .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, subSlug)))
          .limit(1);
      }
      if (!subRow) continue;

      const sizeBytes = verifiedSizes.get(entry.canonicalKey) ?? entry.sizeBytes ?? 0;

      // 1. Check if already indexed under canonicalKey
      const [existingByKey] = await db
        .select({ id: materiales.id })
        .from(materiales)
        .where(eq(materiales.claveAlmacenamiento, entry.canonicalKey))
        .limit(1);

      if (existingByKey) {
        await db
          .update(materiales)
          .set({
            subtemaId: subRow.id,
            tipo: entry.tipo,
            tituloVisible,
            nombreDescarga,
            tamanoBytes: sizeBytes,
          })
          .where(eq(materiales.id, existingByKey.id));
        updated += 1;
        continue;
      }

      // 2. Migrate existing row previously indexed from shared/ in place (preserving visibility & IDs)
      const existingInSubtema = await db
        .select({
          id: materiales.id,
          nombreDescarga: materiales.nombreDescarga,
          tituloVisible: materiales.tituloVisible,
        })
        .from(materiales)
        .where(eq(materiales.subtemaId, subRow.id));

      const matchedLegacy = existingInSubtema.find(
        (row) =>
          row.nombreDescarga.normalize("NFC") === nombreDescarga ||
          row.tituloVisible.normalize("NFC") === tituloVisible,
      );

      if (matchedLegacy) {
        await db
          .update(materiales)
          .set({
            claveAlmacenamiento: entry.canonicalKey,
            tipo: entry.tipo,
            tituloVisible,
            nombreDescarga,
            tamanoBytes: sizeBytes,
          })
          .where(eq(materiales.id, matchedLegacy.id));
        updated += 1;
        continue;
      }

      // 3. Insert fresh material entry
      await db.insert(materiales).values({
        subtemaId: subRow.id,
        tipo: entry.tipo,
        claveAlmacenamiento: entry.canonicalKey,
        tituloVisible,
        nombreDescarga,
        tamanoBytes: sizeBytes,
        estadoVisibilidad: "bloqueado",
      });
      inserted += 1;
    }

    console.log(
      `[index-local-media] Catalog map applied (${seenBloques.size} bloques, ${updated} updated, ${inserted} inserted) from ${absMediaRoot}`,
    );
  } finally {
    await pool.end();
  }
}

function getArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

const mapFile = getArgValue("--map");
const mediaRoot = getArgValue("--media-root") ?? process.env.MEDIA_ROOT_PATH;
const sourceDir = getArgValue("--dir") ?? process.env.MEDIA_ROOT_PATH;
const resetFlag = process.argv.includes("--reset");

if (mapFile) {
  if (!mediaRoot) {
    console.error(
      "Usage: pnpm tsx scripts/index-local-media.ts --map ../data/media-catalog-map.json --media-root ../lib [--reset]",
    );
    process.exit(1);
  }
  void indexFromCatalogMap(mapFile, mediaRoot, resetFlag);
} else if (sourceDir) {
  void indexLocalMedia(sourceDir, resetFlag);
} else {
  console.error(
    "Usage:\n  pnpm tsx scripts/index-local-media.ts --map ../data/media-catalog-map.json --media-root ../lib [--reset]\n  pnpm tsx scripts/index-local-media.ts --dir /path/to/media [--reset]",
  );
  process.exit(1);
}
