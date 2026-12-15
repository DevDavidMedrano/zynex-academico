import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { courses } from "./academic";
import { assignments } from "./coursework";
import { users } from "./identity";
import { institutions } from "./institutions";

/**
 * Nota de un alumno en una actividad (una por alumno y actividad). Se guardan los puntos de la actividad (ADR 0003);
 * la penalización por tardía se congela al calificar.
 */
export const grades = pgTable(
  "grades",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    assignmentId: uuid()
      .notNull()
      .references(() => assignments.id, { onDelete: "restrict" }),
    studentId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    points: numeric({ precision: 7, scale: 3 }).notNull(),
    rubricScores: jsonb().$type<Record<string, string | null>>(),
    qualitativeLevel: text(),
    feedback: text().notNull().default(""),
    privateNote: text().notNull().default(""),
    published: boolean().notNull().default(false),
    publishedAt: timestamp({ withTimezone: true }),
    gradedVersion: smallint(),
    late: boolean().notNull().default(false),
    penaltyPct: smallint().notNull().default(0),
    needsReview: boolean().notNull().default(false),
    /** Examen con preguntas por revisar (o en modo manual): no se publica en lote y no cuenta hasta revisarse. */
    pending: boolean().notNull().default(false),
    gradedBy: text().notNull(),
    gradedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    unique("grades_assignment_student_uq").on(t.assignmentId, t.studentId),
    index("grades_student_idx").on(t.institutionId, t.studentId),
    check("grades_points_chk", sql`${t.points} >= 0`),
    check("grades_penalty_chk", sql`${t.penaltyPct} between 0 and 100`),
  ],
);

/** Ponderación por clase para todo el ciclo (decisión del usuario). Sin fila = valores por defecto 30/40/20/10. */
export const courseWeightings = pgTable(
  "course_weightings",
  {
    courseId: uuid()
      .primaryKey()
      .references(() => courses.id, { onDelete: "cascade" }),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    homework: smallint().notNull(),
    exams: smallint().notNull(),
    projects: smallint().notNull(),
    participation: smallint().notNull(),
    updatedBy: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("course_weightings_sum_chk", sql`${t.homework} + ${t.exams} + ${t.projects} + ${t.participation} = 100`),
  ],
);

/** Plantillas de rúbrica compartidas por la escuela. */
export const rubricTemplates = pgTable(
  "rubric_templates",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text().notNull(),
    criteria: jsonb().$type<{ name: string; description: string; max: string }[]>().notNull(),
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("rubric_templates_name_uq").on(t.institutionId, t.name)],
);
