import type { Actor } from "../../../shared/kernel/actor";
import { localDate } from "../../../shared/kernel/dates";
import { type AttendanceStatus, assertValidRollCall } from "../domain/attendance";
import { type AttendanceDeps, courseOfTeacher } from "./attendance.deps";

/** Guarda el pase de lista de un día (sin fechas futuras; cada alumno con estado). Las correcciones quedan en bitácora. */
export class SaveRollCallUseCase {
  constructor(private readonly d: AttendanceDeps) {}

  async execute(
    actor: Actor,
    courseId: string,
    input: { date: string; entries: { studentId: string; status: AttendanceStatus }[] },
  ) {
    await this.d.uow.run(async () => {
      await courseOfTeacher(this.d, actor, courseId);
      const settings = await this.d.collab.settings(actor);
      const enrolled = await this.d.collab.enrolledStudentIds(actor.institutionId, courseId);
      assertValidRollCall(input.date, localDate(this.d.clock.now(), settings.timezone), enrolled, input.entries);
      const before = await this.d.attendance.list(actor.institutionId, {
        courseIds: [courseId],
        from: input.date,
        to: input.date,
      });
      const prev = new Map(before.map((r) => [r.studentId, r.status]));
      const changes = input.entries
        .filter((e) => prev.has(e.studentId) && prev.get(e.studentId) !== e.status)
        .map((e) => ({ studentId: e.studentId, from: prev.get(e.studentId), to: e.status }));
      await this.d.attendance.saveDay(actor.institutionId, courseId, input.date, input.entries, actor.userId);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: before.length === 0 ? "attendance.recorded" : "attendance.corrected",
        entityType: "course",
        entityId: courseId,
        details: { date: input.date, students: input.entries.length, changes },
      });
    });
  }
}
