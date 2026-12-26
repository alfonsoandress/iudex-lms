import { getServerEnv } from "@/lib/env/server";
import { createDb, type DatabaseConnection } from "./client";

const globalForDb = globalThis as unknown as {
  iudexDbConnection?: DatabaseConnection;
};

/**
 * Returns a process-wide pooled Drizzle connection for server routes and Server Components.
 */
export function getDb(): DatabaseConnection["db"] {
  if (!globalForDb.iudexDbConnection) {
    const { DATABASE_URL } = getServerEnv();
    globalForDb.iudexDbConnection = createDb(DATABASE_URL);
  }
  return globalForDb.iudexDbConnection.db;
}
