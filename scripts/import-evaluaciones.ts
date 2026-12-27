import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, count, eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { runMigrations } from "../src/db/migrate";
import { bloques, subtemas, temas } from "../src/db/schema/curriculum";
import {
  evaluaciones,
  opcionesRespuesta,
  preguntas,
} from "../src/db/schema/evaluation";

const DEFAULT_DB_URL =
  process.env.DATABASE_URL ??
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_dev";

interface CatalogOption {
  orden: number;
  texto: string;
  esCorrecta: boolean;
}

interface CatalogQuestion {
  orden: number;
  enunciado: string;
  opciones: CatalogOption[];
}

interface CatalogEvaluation {
  slug: string;
  bloque: string;
  tema: string;
  subtema: string;
  tipo:
    | "test_apartado"
    | "test_tema"
    | "test_repaso"
    | "test_general"
    | "caso_practico";
  tituloVisible: string;
  enunciadoCompartido: string | null;
  preguntas: CatalogQuestion[];
}

interface EvaluacionesCatalogFile {
  version: number;
  evaluations: CatalogEvaluation[];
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

function extractTopicNumber(name: string): number | null {
  const match = name.match(/\btema\s*(\d+)\b/i);
  return match ? Number.parseInt(match[1] ?? "", 10) : null;
}

/**
 * Idempotently imports parsed interactive tests & Casos Practicos into PostgreSQL,
 * linking every evaluation to its corresponding "Formularios" subtema in the Explorer.
 */
async function importEvaluaciones(catalogPath: string, forceQuestions: boolean) {
  const absPath = path.resolve(catalogPath);
  const raw = await readFile(absPath, "utf-8");
  const parsed = JSON.parse(raw) as EvaluacionesCatalogFile;

  if (!Array.isArray(parsed.evaluations) || parsed.evaluations.length === 0) {
    throw new Error(`No evaluations found in ${absPath}`);
  }

  await runMigrations(DEFAULT_DB_URL);
  const { pool, db } = createDb(DEFAULT_DB_URL);

  try {
    let createdCount = 0;
    let updatedCount = 0;
    let questionsInserted = 0;

    for (const ev of parsed.evaluations) {
      const bloqueName = ev.bloque.normalize("NFC");
      const temaName = ev.tema.normalize("NFC");
      const subtemaName = ev.subtema.normalize("NFC");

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
          numeroTema: extractTopicNumber(temaName),
          tituloVisible: temaName,
          orden: temaSlug === "formularios" ? 1 : 99,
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
      await db
        .insert(subtemas)
        .values({
          temaId: temaRow.id,
          slug: subSlug,
          tituloVisible: subtemaName,
          orden: subSlug === "formularios" ? 1 : 99,
          estadoVisibilidad: "publicado",
        })
        .onConflictDoNothing({ target: [subtemas.temaId, subtemas.slug] });

      const [subRow] = await db
        .select()
        .from(subtemas)
        .where(and(eq(subtemas.temaId, temaRow.id), eq(subtemas.slug, subSlug)))
        .limit(1);
      if (!subRow) continue;

      const [existingEv] = await db
        .select({ id: evaluaciones.id })
        .from(evaluaciones)
        .where(eq(evaluaciones.slug, ev.slug))
        .limit(1);

      let evalId: string;
      if (existingEv) {
        evalId = existingEv.id;
        await db
          .update(evaluaciones)
          .set({
            bloqueId: bloqueRow.id,
            subtemaId: subRow.id,
            tipo: ev.tipo,
            tituloVisible: ev.tituloVisible.normalize("NFC"),
            enunciadoCompartido: ev.enunciadoCompartido
              ? ev.enunciadoCompartido.normalize("NFC")
              : null,
            actualizadoEn: new Date(),
          })
          .where(eq(evaluaciones.id, evalId));
        updatedCount += 1;
      } else {
        const [insertedEv] = await db
          .insert(evaluaciones)
          .values({
            bloqueId: bloqueRow.id,
            subtemaId: subRow.id,
            slug: ev.slug,
            tipo: ev.tipo,
            tituloVisible: ev.tituloVisible.normalize("NFC"),
            enunciadoCompartido: ev.enunciadoCompartido
              ? ev.enunciadoCompartido.normalize("NFC")
              : null,
            estadoVisibilidad: "bloqueado",
          })
          .returning({ id: evaluaciones.id });
        evalId = insertedEv!.id;
        createdCount += 1;
      }

      const [qCountRow] = await db
        .select({ n: count() })
        .from(preguntas)
        .where(eq(preguntas.evaluacionId, evalId));
      const existingQuestionsCount = Number(qCountRow?.n ?? 0);

      if (existingQuestionsCount > 0 && !forceQuestions) {
        continue;
      }

      await db.transaction(async (tx) => {
        if (existingQuestionsCount > 0) {
          await tx.delete(preguntas).where(eq(preguntas.evaluacionId, evalId));
        }

        const insertedQs = await tx
          .insert(preguntas)
          .values(
            ev.preguntas.map((q) => ({
              evaluacionId: evalId,
              orden: q.orden,
              enunciado: q.enunciado.normalize("NFC"),
            })),
          )
          .returning({ id: preguntas.id, orden: preguntas.orden });

        const qIdByOrden = new Map(insertedQs.map((row) => [row.orden, row.id]));
        const optionRows: Array<{
          preguntaId: string;
          orden: number;
          texto: string;
          esCorrecta: boolean;
        }> = [];

        for (const q of ev.preguntas) {
          const preguntaId = qIdByOrden.get(q.orden);
          if (!preguntaId) continue;
          for (const opt of q.opciones) {
            optionRows.push({
              preguntaId,
              orden: opt.orden,
              texto: opt.texto.normalize("NFC"),
              esCorrecta: opt.esCorrecta,
            });
          }
        }

        if (optionRows.length > 0) {
          const CHUNK = 500;
          for (let i = 0; i < optionRows.length; i += CHUNK) {
            await tx
              .insert(opcionesRespuesta)
              .values(optionRows.slice(i, i + CHUNK));
          }
        }
      });

      questionsInserted += ev.preguntas.length;
    }

    console.log(
      `[import-evaluaciones] OK: ${createdCount} created, ${updatedCount} updated, ${questionsInserted} questions loaded.`,
    );
  } finally {
    await pool.end();
  }
}

const fileIdx = process.argv.indexOf("--file");
const catalogFile = fileIdx !== -1 ? process.argv[fileIdx + 1] : undefined;

if (!catalogFile) {
  console.error(
    "Usage: pnpm tsx scripts/import-evaluaciones.ts --file ../data/evaluaciones-catalog.json [--force-questions]",
  );
  process.exit(1);
}

const forceQuestions = process.argv.includes("--force-questions");
void importEvaluaciones(catalogFile, forceQuestions);
