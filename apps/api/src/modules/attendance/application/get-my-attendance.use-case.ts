import type { Actor } from "../../../shared/kernel/actor";
import { summarize } from "../domain/attendance";
import { type AttendanceDeps, termRange } from "./attendance.deps";

/** Asistencia del alumno en el periodo: general, por materia e incidencias (faltas, retardos, justificadas). */
export class GetMyAttendanceUseCase {
  constructor(private readonly d: AttendanceDeps) {}

  async execute(actor: Actor, termId?: string) {
    const courses = await this.d.collab.courses(actor.institutionId, { studentId: actor.userId });
    const range = await termRange(this.d, actor, termId);
    const [rows, settings] = await Promise.all([
      this.d.attendance.list(actor.institutionId, {
        courseIds: courses.map((c) => c.id),
        studentId: actor.userId,
        ...range,
      }),
      this.d.collab.settings(actor),
    ]);
    const byId = new Map(courses.map((c) => [c.id, c]));
    return {
      threshold: settings.attendanceThreshold,
      overall: summarize(rows.map((r) => r.status)),
      courses: courses
        .map((c) => ({
          course: { id: c.id, subject: c.subject, group: c.group },
          summary: summarize(rows.filter((r) => r.courseId === c.id).map((r) => r.status)),
        }))
        .sort((a, b) => a.course.subject.localeCompare(b.course.subject, "es")),
      incidents: rows
        .filter((r) => r.status !== "present")
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => ({
          date: r.date,
          course: { subject: byId.get(r.courseId)?.subject ?? "", group: byId.get(r.courseId)?.group ?? "" },
          status: r.status,
        })),
    };
  }
}
