import { formatReceiptNumber, type SubmissionVersion, withNewVersion } from "../domain/submission";
import type { SubmissionsDeps } from "./submissions.deps";

/**
 * Registra el envío de un intento de examen como una versión con folio (la invoca el módulo de exámenes, que ya
 * autorizó al alumno, o el trabajo programado de envío automático). Idempotente por intento.
 */
export class RecordQuizVersionUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(
    institutionId: string,
    input: { assignmentId: string; studentId: string; attemptId: string; late: boolean; submittedAt: Date },
  ): Promise<{ versionNumber: number; receiptNumber: string }> {
    const submission = await this.d.submissions.lockOrCreate(
      institutionId,
      input.assignmentId,
      input.studentId,
      this.d.ids.next(),
    );
    const previous = await this.d.submissions.findVersionByIdempotencyKey(submission.id, input.attemptId);
    if (previous) return { versionNumber: previous.number, receiptNumber: previous.receiptNumber };
    const year = input.submittedAt.getUTCFullYear();
    const sequence = await this.d.submissions.nextReceiptSequence(institutionId, year);
    const next = withNewVersion(submission, {
      receiptNumber: formatReceiptNumber(year, sequence),
      late: input.late,
      submittedAt: input.submittedAt,
      submittedBy: input.studentId,
      text: "",
      links: [],
      comment: "",
      fileIds: [],
    });
    const added = next.versions.at(-1) as SubmissionVersion;
    await this.d.submissions.addVersion(institutionId, submission.id, this.d.ids.next(), added, input.attemptId);
    if (submission.status !== "exempt") await this.d.submissions.setStatus(institutionId, submission.id, "submitted");
    await this.d.audit.record({
      institutionId,
      actorId: input.studentId,
      action: "submission.quiz_submitted",
      entityType: "submission",
      entityId: submission.id,
      details: {
        receiptNumber: added.receiptNumber,
        version: added.number,
        late: added.late,
        attemptId: input.attemptId,
      },
    });
    return { versionNumber: added.number, receiptNumber: added.receiptNumber };
  }
}
