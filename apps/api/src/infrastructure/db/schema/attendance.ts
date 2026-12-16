import { sql } from "drizzle-orm";
import { check, date, index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { courses } from "./academic";
import { users } from "./identity";
import { institutions } from "./institutions";

/** Asistencia: una fila por clase, día (fecha de calendario en la zona de la escuela) y alumno. */
export const attendanceRecords = pgTable(
  "attendance_records",
  {
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    courseId: uuid()
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    date: date().notNull(),
    studentId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text().notNull(),
    recordedBy: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "attendance_records_pk", columns: [t.courseId, t.date, t.studentId] }),
    index("attendance_student_idx").on(t.institutionId, t.studentId, t.date),
    check("attendance_status_chk", sql`${t.status} in ('present', 'late', 'absent', 'excused')`),
  ],
);
