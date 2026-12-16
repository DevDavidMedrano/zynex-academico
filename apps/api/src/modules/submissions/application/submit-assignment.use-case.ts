import type { Actor } from "../../../shared/kernel/actor";
import {
  formatReceiptNumber,
  type SubmissionContent,
  type SubmissionVersion,
  withNewVersion,
} from "../domain/submission";
import { assertSubmissionContent } from "../domain/submission-content";
import { decideSubmission } from "../domain/submission-policy";
import { SubmissionBlockedError } from "../domain/submissions.errors";
import { hasCurrentGrade } from "./grade-status";
import { SUBMISSIONS_PER_MINUTE, type SubmissionsDeps } from "./submissions.deps";

export interface ReceiptDto {
  receiptNumber: string;
  versionNumber: number;
  submittedAt: string;
  late: boolean;
  studentName: string;
  assignmentTitle: string;
  files: { id: string; name: string; sizeBytes: number; contentType: string }[];
  links: string[];
  hasText: boolean;
}

/**
 * Envía una versión con folio (AGENTS §16): se confirma solo si se guardó, dentro de una transacción con la fila de la
 * entrega bloqueada. Con `Idempotency-Key`, un reintento (incluso simultáneo) devuelve el mismo comprobante.
 */
export class SubmitAssignmentUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(
    actor: Actor,
    assignmentId: string,
    content: SubmissionContent,
    idempotencyKey: string | null,
  ): Promise<ReceiptDto> {
    const { assignment, course } = await this.d.assignments.forStudent(actor, assignmentId);
    if (assignment.submissionModes.includes("quiz")) {
      throw new SubmissionBlockedError("Este es un examen en línea: preséntalo desde «Exámenes».", { reason: "QUIZ" });
    }
    await this.d.rateLimiter.consume(`submit:${actor.userId}:${assignmentId}`, SUBMISSIONS_PER_MINUTE, 60);
    const maxFiles = await this.d.limits.maxFiles(actor);
    await this.d.files.assertOwnReadyFiles(actor, content.fileIds);
    const names = await this.d.directory.names(actor.institutionId, [actor.userId]);
    const studentName = names.get(actor.userId)?.fullName ?? "";
    const receipt = async (v: SubmissionVersion): Promise<ReceiptDto> => {
      const files = await this.d.files.infoByIds(actor.institutionId, v.fileIds);
      return {
        receiptNumber: v.receiptNumber,
        versionNumber: v.number,
        submittedAt: v.submittedAt.toISOString(),
        late: v.late,
        studentName,
        assignmentTitle: assignment.title,
        files: v.fileIds.flatMap((id) => files.get(id) ?? []),
        links: v.links,
        hasText: v.text.trim().length > 0,
      };
    };

    const version = await this.d.uow.run(async () => {
      const submission = await this.d.submissions.lockOrCreate(
        actor.institutionId,
        assignmentId,
        actor.userId,
        this.d.ids.next(),
      );
      if (idempotencyKey) {
        const previous = await this.d.submissions.findVersionByIdempotencyKey(submission.id, idempotencyKey);
        if (previous) return previous;
      }
      const now = this.d.clock.now();
      const [gradeView] = await this.d.grades.views(
        actor,
        new Map([[assignment.id, assignment.maxPointsMilli]]),
        actor.userId,
      );
      const decision = decideSubmission(assignment, submission, now, hasCurrentGrade(gradeView));
      if (!decision.allowed) throw new SubmissionBlockedError(decision.message, { reason: decision.reason });
      assertSubmissionContent(content, assignment.submissionModes, maxFiles);

      const year = now.getUTCFullYear();
      const sequence = await this.d.submissions.nextReceiptSequence(actor.institutionId, year);
      const next = withNewVersion(submission, {
        receiptNumber: formatReceiptNumber(year, sequence),
        late: decision.late,
        submittedAt: now,
        submittedBy: actor.userId,
        text: content.text,
        links: content.links,
        comment: content.comment,
        fileIds: content.fileIds,
      });
      const added = next.versions.at(-1) as SubmissionVersion;
      await this.d.submissions.addVersion(actor.institutionId, submission.id, this.d.ids.next(), added, idempotencyKey);
      await this.d.submissions.saveDraft(actor.institutionId, submission.id, next.draft);
      await this.d.submissions.setStatus(actor.institutionId, submission.id, next.status);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: decision.revision ? "submission.revision_submitted" : "submission.submitted",
        entityType: "submission",
        entityId: submission.id,
        details: { receiptNumber: added.receiptNumber, version: added.number, late: added.late },
      });
      await this.d.notifier.notify(actor.institutionId, {
        userIds: [course.teacherId],
        text: `${studentName} envió ${assignment.title} (versión ${added.number}).`,
        link: `/entregas/${submission.id}`,
      });
      return added;
    });
    return receipt(version);
  }
}
