import { index, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./identity";
import { institutions } from "./institutions";

/** Grupos (o secciones en universidad): "A", "B"… */
export const groups = pgTable(
  "groups",
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("groups_institution_name_uq").on(t.institutionId, t.name)],
);

/** Materias: "Matemáticas", "Español"… */
export const subjects = pgTable(
  "subjects",
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    name: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("subjects_institution_name_uq").on(t.institutionId, t.name)],
);

/** Clase = materia × grupo × docente. Ancla de actividades, ponderación, asistencia y avisos en fases siguientes. */
export const courses = pgTable(
  "courses",
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    subjectId: uuid()
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    groupId: uuid()
      .notNull()
      .references(() => groups.id, { onDelete: "restrict" }),
    teacherId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("courses_subject_group_uq").on(t.subjectId, t.groupId),
    index("courses_institution_teacher_idx").on(t.institutionId, t.teacherId),
  ],
);

/** Inscripción de un alumno en una clase. Es la única fuente de permisos del alumno sobre una clase. */
export const enrollments = pgTable(
  "enrollments",
  {
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    studentId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "enrollments_pk", columns: [t.courseId, t.studentId] }),
    index("enrollments_student_idx").on(t.institutionId, t.studentId),
  ],
);
