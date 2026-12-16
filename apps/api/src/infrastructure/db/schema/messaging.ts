import { index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { courses } from "./academic";
import { users } from "./identity";
import { institutions } from "./institutions";

/** Avisos: de una clase (docente) o institucionales (`courseId` null, administrador). */
export const announcements = pgTable(
  "announcements",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    courseId: uuid().references(() => courses.id, { onDelete: "cascade" }),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text().notNull(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index("announcements_course_idx").on(t.institutionId, t.courseId, t.createdAt)],
);

/** Mensajes: un hilo por (clase, alumno) entre el alumno y el docente de la clase (AGENTS §17). */
export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    studentId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    senderId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    /** Docente de la clase cuando se escribió: si la clase cambia de docente, el nuevo no lee conversaciones previas. */
    teacherId: text(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [index("messages_thread_idx").on(t.institutionId, t.courseId, t.studentId, t.createdAt)],
);

/** Hasta cuándo leyó cada usuario un hilo (contador de no leídos). */
export const threadReads = pgTable(
  "thread_reads",
  {
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    studentId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lastReadAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [unique("thread_reads_uq").on(t.courseId, t.studentId, t.userId)],
);

/**
 * Notificaciones dentro de la app. `dedupeKey` evita duplicados cuando un trabajo programado se repite
 * (p. ej. «assignment-visible:<actividad>»).
 */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text().notNull(),
    link: text(),
    dedupeKey: text(),
    createdAt: timestamp({ withTimezone: true }).notNull(),
    readAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("notifications_user_idx").on(t.institutionId, t.userId, t.createdAt),
    unique("notifications_dedupe_uq").on(t.userId, t.dedupeKey),
  ],
);
