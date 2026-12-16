import type { Actor } from "../../../shared/kernel/actor";
import { localDate } from "../../../shared/kernel/dates";
import { type AttendanceDeps, courseOfTeacher } from "./attendance.deps";

/** Pase de lista de un día: alumnos inscritos con su estado guardado (o vacío si aún no se registra). */
export class GetRollCallUseCase {
  constructor(private readonly d: AttendanceDeps) {}

  async execute(actor: Actor, courseId: string, date: string) {
    await courseOfTeacher(this.d, actor, courseId);
    const [enrolled, rows, settings] = await Promise.all([
      this.d.collab.enrolledStudentIds(actor.institutionId, courseId),
      this.d.attendance.list(actor.institutionId, { courseIds: [courseId], from: date, to: date }),
      this.d.collab.settings(actor),
    ]);
    const names = await this.d.collab.names(actor.institutionId, enrolled);
    const status = new Map(rows.map((r) => [r.studentId, r.status]));
    return {
      date,
      today: localDate(this.d.clock.now(), settings.timezone),
      saved: rows.length > 0,
      students: enrolled
        .map((id) => ({
          id,
          fullName: names.get(id)?.fullName ?? "",
          username: names.get(id)?.username ?? "",
          status: status.get(id) ?? null,
        }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, "es")),
    };
  }
}
