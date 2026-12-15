import { resolve } from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { readEnv } from "../config/env";
import { createDatabase } from "./client";

/** Aplica las migraciones versionadas de ./drizzle (nunca usar `drizzle-kit push` en producción). */
const env = readEnv();
const { db, sql } = createDatabase(env.DATABASE_URL);
try {
  await migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
  console.log("Migraciones aplicadas.");
} finally {
  await sql.end();
}
