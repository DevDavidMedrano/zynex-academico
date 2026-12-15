import { readEnv } from "../config/env";
import { createDatabase } from "./client";
import { institutions } from "./schema";

/** Datos de desarrollo (ficticios, basados en la beta). Idempotente: no duplica si ya existen. */
const env = readEnv();
if (env.NODE_ENV === "production") {
  console.error("El seed de desarrollo no se ejecuta en producción.");
  process.exit(1);
}

const { db, sql } = createDatabase(env.DATABASE_URL);
try {
  const existing = await db.select({ id: institutions.id }).from(institutions).limit(1);
  if (existing.length > 0) {
    console.log("La institución de ejemplo ya existe; no se insertó nada.");
  } else {
    await db.insert(institutions).values({ name: "Colegio Demo Zynex", educationLevel: "secondary", gradeScale: 10 });
    console.log("Institución de ejemplo creada: Colegio Demo Zynex.");
  }
} finally {
  await sql.end();
}
