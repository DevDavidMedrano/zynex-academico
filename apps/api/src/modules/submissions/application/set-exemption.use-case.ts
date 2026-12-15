import type { Actor } from "../../../shared/kernel/actor";
import { statusAfterGrading, withoutExemption } from "../domain/submission";
import { InvalidSubmissionError } from "../domain/submissions.errors";
import type { SubmissionsDeps } from "./submissions.deps";

/** Exentar (o quitar el exento) a un alumno destinatario. El exento no cuenta en el promedio ni es un cero. */
export class SetExemptionUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, assignmentId: string, input: { studentId: string; exempt: boolean }): Promise<void> {
    await this.d.uow.run(async () => {
      const { assignment } = await this.d.assignments.forTeacher(actor, assignmentId);
      const recipients = await this.d.assignments.recipientIds(actor.institutionId, assignment.id);
      if (!recipients.includes(input.studentId)) {
        throw new InvalidSubmissionError("El alumno no es destinatario de esta actividad.");
      }
      const existing = await this.d.submissions.findOne(actor.institutionId, assignmentId, input.studentId);
      if (input.exempt) {
        if (existing) await this.d.submissions.setStatus(actor.institutionId, existing.id, "exempt");
        else {
          await this.d.submissions.insert({
            id: this.d.ids.next(),
            institutionId: actor.institutionId,
            assignmentId,
            studentId: input.studentId,
            status: "exempt",
            draft: null,
            versions: [],
            revision: null,
          });
        }
      } else if (existing?.status === "exempt") {
        const [gradeView] = await this.d.grades.views(
          actor,
          new Map([[assignment.id, assignment.maxPointsMilli]]),
          input.studentId,
        );
        const restored = withoutExemption(existing);
        const graded = gradeView && !gradeView.stale ? statusAfterGrading(restored, gradeView.published) : null;
        await this.d.submissions.setStatus(actor.institutionId, existing.id, graded ?? restored.status);
      } else {
        return;
      }
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: input.exempt ? "submission.exempted" : "submission.exemption_removed",
        entityType: "assignment",
        entityId: assignmentId,
        details: { studentId: input.studentId },
      });
    });
  }
}
