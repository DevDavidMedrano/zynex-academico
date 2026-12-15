import { sql } from "drizzle-orm";
import { check, date, numeric, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

/** Nivel educativo guardado en inglés; la interfaz lo muestra en español (Primaria, Secundaria, Universidad). */
export const EDUCATION_LEVELS = ["primary", "secondary", "university"] as const;

export const DEFAULT_FILE_FORMATS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "txt",
  "zip",
];

/** Institución (escuela) y su configuración. v1.0 arranca con una, pero toda tabla de negocio referencia `institution_id`. */
export const institutions = pgTable(
  "institutions",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    educationLevel: text().$type<(typeof EDUCATION_LEVELS)[number]>().notNull().default("secondary"),
    cycleName: text().notNull().default("2026–2027"),
    currentTermId: uuid(),
    gradeScale: smallint().notNull().default(10),
    passingGrade: numeric({ precision: 6, scale: 3 }).notNull().default("6"),
    riskThreshold: numeric({ precision: 6, scale: 3 }).notNull().default("7"),
    attendanceThreshold: smallint().notNull().default(85),
    decimals: smallint().notNull().default(1),
    maxFileMb: smallint().notNull().default(10),
    maxFilesPerSubmission: smallint().notNull().default(5),
    allowedFormats: text().array().notNull().default(DEFAULT_FILE_FORMATS),
    timezone: text().notNull().default("America/Mexico_City"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("institutions_grade_scale_chk", sql`${t.gradeScale} in (10, 100)`),
    check("institutions_education_level_chk", sql`${t.educationLevel} in ('primary', 'secondary', 'university')`),
    check("institutions_decimals_chk", sql`${t.decimals} between 0 and 2`),
    check("institutions_passing_grade_chk", sql`${t.passingGrade} >= 0 and ${t.passingGrade} <= ${t.gradeScale}`),
    check("institutions_risk_threshold_chk", sql`${t.riskThreshold} >= 0 and ${t.riskThreshold} <= ${t.gradeScale}`),
    check("institutions_attendance_threshold_chk", sql`${t.attendanceThreshold} between 0 and 100`),
    check("institutions_max_file_mb_chk", sql`${t.maxFileMb} between 1 and 100`),
    check("institutions_max_files_chk", sql`${t.maxFilesPerSubmission} between 1 and 20`),
  ],
);

/** Periodos del ciclo escolar (parcial, bimestre, semestre…; el nombre lo define la escuela). */
export const terms = pgTable(
  "terms",
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: smallint().notNull(),
    startsOn: date(),
    endsOn: date(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("terms_institution_name_uq").on(t.institutionId, t.name),
    check("terms_dates_chk", sql`${t.startsOn} is null or ${t.endsOn} is null or ${t.startsOn} <= ${t.endsOn}`),
  ],
);
