import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { isRecipient, type Publication } from "../domain/assignment";
import type { AssignmentsDeps } from "./assignments.deps";
import { toAssignmentDto } from "./to-assignment-dto";

/** Actividades de las clases del docente, de la fecha límite más lejana a la más cercana (como la beta). */
export class ListTeacherAssignmentsUseCase {
  constructor(private readonly d: AssignmentsDeps) {}

  async execute(actor: Actor, filter: { courseId?: string; publication?: Publication }) {
    assertRole(actor, "teacher");
    const courses = (await this.d.courses.courses(actor.institutionId, { teacherId: actor.userId })).filter(
      (c) => !filter.courseId || c.id === filter.courseId,
    );
    const byId = new Map(courses.map((c) => [c.id, c]));
    const list = await this.d.assignments.list(actor.institutionId, {
      courseIds: [...byId.keys()],
      publication: filter.publication,
    });
    const stats = await this.d.activity.stats(
      actor.institutionId,
      list.map((a) => a.id),
    );
    const now = this.d.clock.now();
    // Inscritos una vez por clase (no por actividad).
    const enrolled = new Map<string, string[]>();
    for (const courseId of new Set(list.map((a) => a.courseId))) {
      enrolled.set(courseId, await this.d.courses.enrolledStudentIds(actor.institutionId, courseId));
    }
    const rows = [];
    for (const a of list) {
      const course = byId.get(a.courseId);
      if (!course) continue;
      const { instructions: _i, links: _l, files: _f, ...summary } = toAssignmentDto(a, course, [], now);
      const recipients = (enrolled.get(a.courseId) ?? []).filter((id) => isRecipient(a, id, true)).length;
      rows.push({ ...summary, counts: { recipients, ...(stats.get(a.id) ?? { submitted: 0, exempt: 0 }) } });
    }
    return rows.sort((x, y) => y.dueAt.localeCompare(x.dueAt));
  }
}
