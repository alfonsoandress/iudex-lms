import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export interface DatabaseConnection {
  pool: Pool;
  db: ReturnType<typeof drizzle<typeof schema>>;
}

/**
 * Creates a pooled PostgreSQL + Drizzle instance for the given connection URL.
 */
export function createDb(databaseUrl: string): DatabaseConnection {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  const db = drizzle(pool, { schema });
  return { pool, db };
}
