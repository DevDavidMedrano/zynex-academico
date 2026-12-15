import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/** Conexión a PostgreSQL. Las columnas se nombran en snake_case en la base y camelCase en TypeScript. */
export function createDatabase(url: string) {
  const sql = postgres(url, { max: 10, onnotice: () => {} });
  const db = drizzle(sql, { schema, casing: "snake_case" });
  return { sql, db };
}

export type Database = ReturnType<typeof createDatabase>["db"];
