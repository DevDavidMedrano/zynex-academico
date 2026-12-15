import type { Actor } from "../../../shared/kernel/actor";
import { studentStatus, teacherCell } from "../domain/submission-policy";
import { gradeInfo } from "./grade-status";
import type { SubmissionsDeps } from "./submissions.deps";

/** Tabla del detalle del docente: un renglón por alumno destinatario con su estado y celda (NE/SC/EX/·). */
export class GetRosterUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, assignmentId: string) {
    const { assignment } = await this.d.assignments.forTeacher(actor, assignmentId);
    const studentIds = await this.d.assignments.recipientIds(actor.institutionId, assignment.id);
    const subs = await this.d.submissions.list(actor.institutionId, { assignmentIds: [assignmentId] });
    const byStudent = new Map(subs.map((s) => [s.studentId, s]));
    const names = await this.d.directory.names(actor.institutionId, studentIds);
    const views = await this.d.grades.views(actor, new Map([[assignment.id, assignment.maxPointsMilli]]));
    const viewOf = new Map(views.map((v) => [v.studentId, v]));
    const now = this.d.clock.now();
    const rows = studentIds.map((id) => {
      const s = byStudent.get(id) ?? null;
      // El borrador no cuenta ni se muestra al docente.
      const visible = s && (s.versions.length > 0 || s.status === "exempt") ? s : null;
      const last = visible?.versions.at(-1) ?? null;
      return {
        student: { id, fullName: names.get(id)?.fullName ?? "", username: names.get(id)?.username ?? "" },
        submissionId: visible?.id ?? null,
        status: studentStatus(assignment, visible, now, gradeInfo(viewOf.get(id), { includeDrafts: true })),
        grade: viewOf.get(id)
          ? {
              id: viewOf.get(id)?.gradeId ?? "",
              value: viewOf.get(id)?.value ?? 0,
              published: viewOf.get(id)?.published ?? false,
              needsReview: viewOf.get(id)?.needsReview ?? false,
            }
          : null,
        cell: teacherCell(assignment, visible, now),
        versions: visible?.versions.length ?? 0,
        lastSubmittedAt: last?.submittedAt.toISOString() ?? null,
        late: last?.late ?? false,
      };
    });
    return { rows: rows.sort((a, b) => a.student.fullName.localeCompare(b.student.fullName, "es")) };
  }
}
