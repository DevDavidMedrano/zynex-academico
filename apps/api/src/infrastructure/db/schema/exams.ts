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
import { assignments } from "./coursework";
import { users } from "./identity";
import { institutions } from "./institutions";

export interface StoredQuestion {
  id: string;
  type: "single" | "multiple" | "open";
  text: string;
  points: string;
  options: { id: string; text: string; correct: boolean }[];
  keywords: string[];
  guide: string;
}

/** Examen en línea de una actividad (`evaluation = quiz`). Las preguntas incluyen las respuestas: nunca salen al alumno. */
export const quizzes = pgTable(
  "quizzes",
  {
    assignmentId: uuid()
      .primaryKey()
      .references(() => assignments.id, { onDelete: "cascade" }),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    durationMinutes: smallint().notNull(),
    shuffle: boolean().notNull().default(false),
    grading: text().notNull(),
    showAnswers: text().notNull(),
    publish: text().notNull(),
    questions: jsonb().$type<StoredQuestion[]>().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("quizzes_grading_chk", sql`${t.grading} in ('automatic', 'manual')`),
    check("quizzes_show_answers_chk", sql`${t.showAnswers} in ('after_due', 'never')`),
    check("quizzes_publish_chk", sql`${t.publish} in ('on_grade', 'batch')`),
    check("quizzes_duration_chk", sql`${t.durationMinutes} between 0 and 300`),
  ],
);

/** Intento de un alumno: el reloj (fin) lo fija el servidor al iniciar. */
export const quizAttempts = pgTable(
  "quiz_attempts",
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
    number: smallint().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }),
    submittedAt: timestamp({ withTimezone: true }),
    autoSubmitted: boolean().notNull().default(false),
    late: boolean().notNull().default(false),
    answers: jsonb().$type<Record<string, string | string[]>>().notNull().default({}),
    questionOrder: jsonb().$type<string[]>().notNull(),
    optionOrder: jsonb().$type<Record<string, string[]>>().notNull(),
    scores: jsonb().$type<Record<string, string | null>>(),
    total: numeric({ precision: 7, scale: 3 }),
    pending: boolean().notNull().default(false),
    versionNumber: smallint(),
  },
  (t) => [
    unique("quiz_attempts_number_uq").on(t.assignmentId, t.studentId, t.number),
    index("quiz_attempts_open_idx").on(t.endsAt).where(sql`${t.submittedAt} is null`),
  ],
);
