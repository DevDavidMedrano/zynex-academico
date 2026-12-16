import type { Actor } from "../../../shared/kernel/actor";
import { summarize } from "../domain/attendance";
import { type AttendanceDeps, courseOfTeacher, termRange } from "./attendance.deps";

/** Resumen de asistencia de la clase (docente) en el periodo: por alumno, con sus registros por fecha. */
export class GetCourseAttendanceUseCase {
  constructor(private readonly d: AttendanceDeps) {}

  async execute(actor: Actor, courseId: string, termId?: string) {
    await courseOfTeacher(this.d, actor, courseId);
    const range = await termRange(this.d, actor, termId);
    const [enrolled, rows, settings] = await Promise.all([
      this.d.collab.enrolledStudentIds(actor.institutionId, courseId),
      this.d.attendance.list(actor.institutionId, { courseIds: [courseId], ...range }),
      this.d.collab.settings(actor),
    ]);
    const names = await this.d.collab.names(actor.institutionId, enrolled);
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    return {
      threshold: settings.attendanceThreshold,
      dates,
      students: enrolled
        .map((id) => {
          const mine = rows.filter((r) => r.studentId === id);
          return {
            id,
            fullName: names.get(id)?.fullName ?? "",
            username: names.get(id)?.username ?? "",
            summary: summarize(mine.map((r) => r.status)),
            records: Object.fromEntries(mine.map((r) => [r.date, r.status])),
          };
        })
        .sort((a, b) => a.fullName.localeCompare(b.fullName, "es")),
    };
  }
}
