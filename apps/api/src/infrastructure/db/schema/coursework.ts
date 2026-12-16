import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { courses } from "./academic";
import { users } from "./identity";
import { institutions, terms } from "./institutions";

const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();

/** Archivos privados en S3: la base guarda metadatos y la llave del objeto, nunca el contenido (AGENTS.md §14.4). */
export const files = pgTable(
  "files",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    ownerId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** pending = URL de subida emitida; ready = el servidor verificó tamaño y tipo real. */
    status: text().$type<"pending" | "ready">().notNull().default("pending"),
    storageKey: text().notNull().unique(),
    originalName: text().notNull(),
    extension: text().notNull(),
    contentType: text().notNull(),
    sizeBytes: bigint({ mode: "number" }).notNull(),
    createdAt,
  },
  (t) => [
    index("files_owner_idx").on(t.institutionId, t.ownerId),
    check("files_status_chk", sql`${t.status} in ('pending', 'ready')`),
  ],
);

/** Actividad (tarea, práctica, proyecto, examen, participación) de una clase. */
export const assignments = pgTable(
  "assignments",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    termId: uuid()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    kind: text().notNull(),
    title: text().notNull(),
    instructions: text().notNull().default(""),
    publication: text().notNull(),
    publishAt: timestamp({ withTimezone: true }),
    availableFrom: timestamp({ withTimezone: true }).notNull(),
    dueAt: timestamp({ withTimezone: true }).notNull(),
    closesAt: timestamp({ withTimezone: true }),
    submissionModes: text().array().notNull(),
    maxAttempts: smallint().notNull(),
    latePolicy: text().notNull(),
    latePenaltyPct: smallint().notNull().default(0),
    recipientsMode: text().notNull(),
    evaluation: text().notNull().default("numeric"),
    maxPoints: numeric({ precision: 7, scale: 3 }).notNull(),
    /** Criterios cuando `evaluation = rubric` (el máximo de la actividad es su suma). */
    rubric: jsonb().$type<{ id: string; name: string; description: string; max: string }[]>(),
    links: jsonb().$type<{ title: string; url: string }[]>().notNull().default([]),
    createdBy: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Se avisó a los alumnos que la actividad ya es visible (publicación inmediata o al llegar la hora programada). */
    announcedAt: timestamp({ withTimezone: true }),
    /** Se enviaron los recordatorios de 24 h antes de la fecha límite. */
    remindedAt: timestamp({ withTimezone: true }),
    createdAt,
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("assignments_course_due_idx").on(t.institutionId, t.courseId, t.dueAt),
    check("assignments_kind_chk", sql`${t.kind} in ('homework', 'practice', 'project', 'exam', 'participation')`),
    check("assignments_publication_chk", sql`${t.publication} in ('draft', 'scheduled', 'published')`),
    check("assignments_late_policy_chk", sql`${t.latePolicy} in ('allow', 'block', 'penalize')`),
    check("assignments_recipients_chk", sql`${t.recipientsMode} in ('group', 'students')`),
    check(
      "assignments_dates_chk",
      sql`${t.availableFrom} <= ${t.dueAt} and (${t.closesAt} is null or ${t.closesAt} >= ${t.dueAt})`,
    ),
    check("assignments_max_points_chk", sql`${t.maxPoints} > 0`),
  ],
);

/** Destinatarios cuando la actividad es para alumnos específicos. */
export const assignmentRecipients = pgTable(
  "assignment_recipients",
  {
    assignmentId: uuid()
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    studentId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ name: "assignment_recipients_pk", columns: [t.assignmentId, t.studentId] })],
);

/** Material de apoyo del docente (archivos). Los enlaces van en `assignments.links`. */
export const assignmentFiles = pgTable(
  "assignment_files",
  {
    assignmentId: uuid()
      .notNull()
      .references(() => assignments.id, { onDelete: "cascade" }),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "restrict" }),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ name: "assignment_files_pk", columns: [t.assignmentId, t.fileId] })],
);

/** Entrega de un alumno para una actividad (una por alumno). El borrador vive aquí; lo enviado, en las versiones. */
export const submissions = pgTable(
  "submissions",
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
    status: text().notNull(),
    draft: jsonb().$type<{ text: string; links: string[]; comment: string; fileIds: string[] }>(),
    revisionInstructions: text(),
    revisionDueAt: timestamp({ withTimezone: true }),
    revisionRequestedAt: timestamp({ withTimezone: true }),
    revisionRequestedBy: text(),
    createdAt,
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("submissions_assignment_student_uq").on(t.assignmentId, t.studentId),
    index("submissions_student_idx").on(t.institutionId, t.studentId),
    check(
      "submissions_status_chk",
      sql`${t.status} in ('draft', 'submitted', 'in_review', 'revision_requested', 'graded', 'exempt')`,
    ),
  ],
);

/** Versión enviada: inmutable, con folio. Se conservan todas (correcciones incluidas). */
export const submissionVersions = pgTable(
  "submission_versions",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    submissionId: uuid()
      .notNull()
      .references(() => submissions.id, { onDelete: "restrict" }),
    number: smallint().notNull(),
    receiptNumber: text().notNull(),
    late: boolean().notNull(),
    text: text().notNull().default(""),
    links: text().array().notNull().default([]),
    comment: text().notNull().default(""),
    submittedAt: timestamp({ withTimezone: true }).notNull(),
    submittedBy: text().notNull(),
    /** Idempotency-Key del envío: un reintento devuelve la misma versión en lugar de crear otra. */
    idempotencyKey: text(),
  },
  (t) => [
    unique("submission_versions_number_uq").on(t.submissionId, t.number),
    unique("submission_versions_receipt_uq").on(t.institutionId, t.receiptNumber),
    unique("submission_versions_idempotency_uq").on(t.submissionId, t.idempotencyKey),
  ],
);

export const submissionVersionFiles = pgTable(
  "submission_version_files",
  {
    versionId: uuid()
      .notNull()
      .references(() => submissionVersions.id, { onDelete: "cascade" }),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "restrict" }),
    position: smallint().notNull(),
  },
  (t) => [primaryKey({ name: "submission_version_files_pk", columns: [t.versionId, t.fileId] })],
);

/** Contador de folios por institución y año (se incrementa con UPDATE … RETURNING dentro de la transacción). */
export const receiptCounters = pgTable(
  "receipt_counters",
  {
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    year: smallint().notNull(),
    last: integer().notNull().default(0),
  },
  (t) => [primaryKey({ name: "receipt_counters_pk", columns: [t.institutionId, t.year] })],
);
