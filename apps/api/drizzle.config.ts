import { defineConfig } from "drizzle-kit";
import { loadDotEnv } from "./src/infrastructure/config/env";

loadDotEnv();
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env (ver .env.example).");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/infrastructure/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url },
  strict: true,
  verbose: true,
});
