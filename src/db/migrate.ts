import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb } from "./client";

const DEFAULT_DEV_DATABASE_URL =
  "postgresql://iudex:iudex_dev_password@127.0.0.1:5432/iudex_dev";

/**
 * Applies all pending SQL migrations from ./drizzle to the target PostgreSQL database.
 */
export async function runMigrations(
  databaseUrl: string = process.env.DATABASE_URL ?? DEFAULT_DEV_DATABASE_URL,
): Promise<void> {
  const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
  const { pool, db } = createDb(databaseUrl);

  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await pool.end();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  runMigrations()
    .then(() => {
      console.log("[db:migrate] Migrations applied successfully.");
    })
    .catch((error: unknown) => {
      console.error("[db:migrate] Failed to apply migrations:", error);
      process.exitCode = 1;
    });
}
