import type { Actor } from "../../../shared/kernel/actor";
import type { SubmissionContent } from "../domain/submission";
import { decideSubmission } from "../domain/submission-policy";
import { SubmissionBlockedError } from "../domain/submissions.errors";
import { hasCurrentGrade } from "./grade-status";
import type { SubmissionsDeps } from "./submissions.deps";

/** Guarda el borrador del alumno (no cuenta como entrega y el docente no lo ve). */
export class SaveDraftUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, assignmentId: string, content: SubmissionContent): Promise<void> {
    const { assignment } = await this.d.assignments.forStudent(actor, assignmentId);
    if (assignment.submissionModes.includes("quiz")) {
      throw new SubmissionBlockedError("Este es un examen en línea: preséntalo desde «Exámenes».", { reason: "QUIZ" });
    }
    await this.d.files.assertOwnReadyFiles(actor, content.fileIds);
    if (content.fileIds.length > (await this.d.limits.maxFiles(actor))) {
      throw new SubmissionBlockedError("Hay más archivos de los permitidos por entrega.");
    }
    await this.d.uow.run(async () => {
      const existing = await this.d.submissions.findOne(actor.institutionId, assignmentId, actor.userId);
      const [gradeView] = await this.d.grades.views(
        actor,
        new Map([[assignment.id, assignment.maxPointsMilli]]),
        actor.userId,
      );
      const decision = decideSubmission(assignment, existing, this.d.clock.now(), hasCurrentGrade(gradeView));
      if (!decision.allowed) throw new SubmissionBlockedError(decision.message, { reason: decision.reason });
      if (existing) {
        await this.d.submissions.saveDraft(actor.institutionId, existing.id, content);
        return;
      }
      await this.d.submissions.insert({
        id: this.d.ids.next(),
        institutionId: actor.institutionId,
        assignmentId,
        studentId: actor.userId,
        status: "draft",
        draft: content,
        versions: [],
        revision: null,
      });
    });
  }
}
