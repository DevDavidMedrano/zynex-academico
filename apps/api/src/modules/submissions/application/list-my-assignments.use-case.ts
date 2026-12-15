import type { Actor } from "../../../shared/kernel/actor";
import { effectiveDueAt, studentStatus } from "../domain/submission-policy";
import { gradeInfo } from "./grade-status";
import type { SubmissionsDeps } from "./submissions.deps";

/** «Actividades» del alumno: las visibles de sus clases con su estado y fecha límite efectiva. */
export class ListMyAssignmentsUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, courseId?: string) {
    const items = await this.d.assignments.listForStudent(actor, courseId);
    const subs = await this.d.submissions.list(actor.institutionId, {
      assignmentIds: items.map((i) => i.assignment.id),
      studentId: actor.userId,
    });
    const byAssignment = new Map(subs.map((s) => [s.assignmentId, s]));
    const views = await this.d.grades.views(
      actor,
      new Map(items.map((i) => [i.assignment.id, i.assignment.maxPointsMilli])),
      actor.userId,
    );
    const viewOf = new Map(views.map((v) => [v.assignmentId, v]));
    const now = this.d.clock.now();
    return items
      .map(({ assignment: a, course }) => {
        const s = byAssignment.get(a.id) ?? null;
        return {
          id: a.id,
          title: a.title,
          kind: a.kind,
          course: { id: course.id, subject: course.subject, group: course.group },
          status: studentStatus(a, s, now, gradeInfo(viewOf.get(a.id), { includeDrafts: false })),
          dueAt: a.dueAt.toISOString(),
          effectiveDueAt: effectiveDueAt(a, s).toISOString(),
          hasDraft: s?.draft !== null && s?.draft !== undefined && s.versions.length === 0,
        };
      })
      .sort((x, y) => x.effectiveDueAt.localeCompare(y.effectiveDueAt));
  }
}
