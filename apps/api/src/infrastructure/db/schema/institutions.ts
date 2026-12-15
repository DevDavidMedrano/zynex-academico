import { sql } from "drizzle-orm";
import { check, numeric, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** Nivel educativo guardado en inglés; la interfaz lo muestra en español (Primaria, Secundaria, Universidad). */
export const EDUCATION_LEVELS = ["primary", "secondary", "university"] as const;

/** Institución (escuela). v1.0 arranca con una, pero toda tabla de negocio referencia `institution_id`. */
export const institutions = pgTable(
  "institutions",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    educationLevel: text().$type<(typeof EDUCATION_LEVELS)[number]>().notNull().default("secondary"),
    gradeScale: smallint().notNull().default(10),
    passingGrade: numeric({ precision: 5, scale: 2 }).notNull().default("6"),
    decimals: smallint().notNull().default(1),
    timezone: text().notNull().default("America/Mexico_City"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("institutions_grade_scale_chk", sql`${t.gradeScale} in (10, 100)`),
    check("institutions_education_level_chk", sql`${t.educationLevel} in ('primary', 'secondary', 'university')`),
    check("institutions_decimals_chk", sql`${t.decimals} between 0 and 2`),
    check("institutions_passing_grade_chk", sql`${t.passingGrade} >= 0 and ${t.passingGrade} <= ${t.gradeScale}`),
  ],
);
