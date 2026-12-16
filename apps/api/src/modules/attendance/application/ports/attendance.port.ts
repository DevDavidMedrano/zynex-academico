import type { Actor } from "../../../../shared/kernel/actor";
import type { AttendanceStatus } from "../../domain/attendance";

export interface AttendanceRow {
  courseId: string;
  date: string;
  studentId: string;
  status: AttendanceStatus;
}

export interface AttendanceRepository {
  list(
    institutionId: string,
    filter: { courseIds: readonly string[]; studentId?: string; from?: string | null; to?: string | null },
  ): Promise<AttendanceRow[]>;
  /** Reemplaza el pase de lista de ese día (inserta o actualiza cada alumno). */
  saveDay(
    institutionId: string,
    courseId: string,
    date: string,
    rows: readonly { studentId: string; status: AttendanceStatus }[],
    recordedBy: string,
  ): Promise<void>;
}

export interface AttendanceCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

export interface AttendanceCollaborators {
  courses(
    institutionId: string,
    filter: { teacherId?: string; studentId?: string; courseIds?: readonly string[] },
  ): Promise<AttendanceCourse[]>;
  enrolledStudentIds(institutionId: string, courseId: string): Promise<string[]>;
  names(institutionId: string, ids: readonly string[]): Promise<Map<string, { fullName: string; username: string }>>;
  settings(actor: Actor): Promise<{ timezone: string; attendanceThreshold: number; currentTermId: string | null }>;
  terms(actor: Actor): Promise<{ id: string; startsOn: string | null; endsOn: string | null }[]>;
}
