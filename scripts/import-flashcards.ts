import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, count, eq, sql } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { bloques, subtemas, temas } from "../src/db/schema/curriculum";
import { mazosTarjetas, tarjetasDinamicas } from "../src/db/schema/flashcards";

const DEFAULT_DB_URL =
  process.env.DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_dev";

interface CatalogCard {
  orden: number;
  apartadoNumero: number;
  apartadoTitulo: string;
  subapartadoRuta: string | null;
  pregunta: string;
  respuesta: string;
  pista: string;
}

interface CatalogDeck {
  slug: string;
  bloque: string;
  tema: string;
  numeroTema: number;
  subtema: string;
  tituloVisible: string;
  tarjetas: CatalogCard[];
}

interface FlashcardsCatalogFile {
  version: number;
  decks: CatalogDeck[];
}

function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "item"
  );
}

/**
 * Idempotently imports parsed Q&A flashcards into PostgreSQL,
 * creating the "Tarjetas dinámicas" folder inside every Tema in the Explorer.
 */
async function importFlashcards(
  catalogPath: string,
  forceCards: boolean,
  publish: boolean,
) {
  const absPath = path.resolve(catalogPath);
  const raw = await readFile(absPath, "utf-8");
  const parsed = JSON.parse(raw) as FlashcardsCatalogFile;

  if (!Array.isArray(parsed.decks) || parsed.decks.length === 0) {
    throw new Error(`No flashcard decks found in ${absPath}`);
  }

  await runMigrations(DEFAULT_DB_URL);
  const { pool, db } = createDb(DEFAULT_DB_URL);

  try {
    let decksCreated = 0;
    let decksUpdated = 0;
    let cardsInserted = 0;
    const now = new Date();

    for (const deck of parsed.decks) {
      const bloqueName = deck.bloque.normalize("NFC");
      const temaName = deck.tema.normalize("NFC");
      const subtemaName = deck.subtema.normalize("NFC");

      const bloqueSlug = slugify(bloqueName);
      await db
        .insert(bloques)
        .values({
          slug: bloqueSlug,
          tituloVisible: bloqueName,
          orden: 99,
        })
        .onConflictDoNothing({ target: bloques.slug });

      const [bloqueRow] = await db
        .select()
        .from(bloques)
        .where(eq(bloques.slug, bloqueSlug))
        .limit(1);
      if (!bloqueRow) continue;

      const temaSlug = slugify(temaName);
      await db
        .insert(temas)
        .values({
          bloqueId: bloqueRow.id,
          slug: temaSlug,
          numeroTema: deck.numeroTema,
          tituloVisible: temaName,
          orden: deck.numeroTema,
          estadoVisibilidad: "publicado",
        })
        .onConflictDoNothing({ target: [temas.bloqueId, temas.slug] });

      const [temaRow] = await db
        .select()
        .from(temas)
        .where(and(eq(temas.bloqueId, bloqueRow.id), eq(temas.slug, temaSlug)))
        .limit(1);
      if (!temaRow) continue;

      const subSlug = slugify(subtemaName);
      const [existingSub] = await db
        .select()
        .from(subtemas)
        .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, subSlug)))
        .limit(1);

      let subRow = existingSub;
      if (!subRow) {
        const [maxOrd] = await db
          .select({
            nextOrden: sql<number>`COALESCE(MAX(${subtemas.orden}), 0) + 1`,
          })
          .from(subtemas)
          .where(eq(subtemas.temaId, temaRow.id));

        const [insertedSub] = await db
          .insert(subtemas)
          .values({
            temaId: temaRow.id,
            slug: subSlug,
            tituloVisible: subtemaName,
            orden: Number(maxOrd?.nextOrden ?? 1),
            estadoVisibilidad: "publicado",
          })
          .returning();
        subRow = insertedSub;
      }
      if (!subRow) continue;

      const [existingDeck] = await db
        .select({ id: mazosTarjetas.id })
        .from(mazosTarjetas)
        .where(eq(mazosTarjetas.temaId, temaRow.id))
        .limit(1);

      let mazoId: string;
      if (existingDeck) {
        mazoId = existingDeck.id;
        await db
          .update(mazosTarjetas)
          .set({
            bloqueId: bloqueRow.id,
            subtemaId: subRow.id,
            slug: deck.slug,
            tituloVisible: deck.tituloVisible.normalize("NFC"),
            ...(publish
              ? { estadoVisibilidad: "publicado", fechaPublicacion: now }
              : {}),
            actualizadoEn: now,
          })
          .where(eq(mazosTarjetas.id, mazoId));
        decksUpdated += 1;
      } else {
        const [insertedDeck] = await db
          .insert(mazosTarjetas)
          .values({
            temaId: temaRow.id,
            subtemaId: subRow.id,
            bloqueId: bloqueRow.id,
            slug: deck.slug,
            tituloVisible: deck.tituloVisible.normalize("NFC"),
            estadoVisibilidad: publish ? "publicado" : "bloqueado",
            fechaPublicacion: publish ? now : null,
          })
          .returning({ id: mazosTarjetas.id });
        mazoId = insertedDeck!.id;
        decksCreated += 1;
      }

      const [cCountRow] = await db
        .select({ n: count() })
        .from(tarjetasDinamicas)
        .where(eq(tarjetasDinamicas.mazoId, mazoId));
      const existingCardsCount = Number(cCountRow?.n ?? 0);

      if (existingCardsCount > 0 && !forceCards) {
        continue;
      }

      await db.transaction(async (tx) => {
        if (existingCardsCount > 0) {
          await tx
            .delete(tarjetasDinamicas)
            .where(eq(tarjetasDinamicas.mazoId, mazoId));
        }

        const rows = deck.tarjetas.map((c) => ({
          mazoId,
          orden: c.orden,
          apartadoNumero: c.apartadoNumero,
          apartadoTitulo: c.apartadoTitulo.normalize("NFC"),
          subapartadoRuta: c.subapartadoRuta
            ? c.subapartadoRuta.normalize("NFC")
            : null,
          pregunta: c.pregunta.normalize("NFC"),
          respuesta: c.respuesta.normalize("NFC"),
          pista: c.pista.normalize("NFC"),
        }));

        const CHUNK = 250;
        for (let i = 0; i < rows.length; i += CHUNK) {
          await tx.insert(tarjetasDinamicas).values(rows.slice(i, i + CHUNK));
        }
      });

      cardsInserted += deck.tarjetas.length;
    }

    console.log(
      `[import-flashcards] OK: ${decksCreated} mazos creados, ${decksUpdated} actualizados, ${cardsInserted} tarjetas insertadas.`,
    );
  } finally {
    await pool.end();
  }
}

async function main() {
  const args = process.argv.slice(2);
  let catalogPath = "../data/flashcards-catalog.json";
  let forceCards = false;
  let publish = false;

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--catalog" && args[i + 1]) {
      catalogPath = args[i + 1]!;
      i += 1;
    } else if (args[i] === "--force") {
      forceCards = true;
    } else if (args[i] === "--publish") {
      publish = true;
    }
  }

  await importFlashcards(catalogPath, forceCards, publish);
}

main().catch((err) => {
  console.error("[import-flashcards] Failed:", err);
  process.exit(1);
});
