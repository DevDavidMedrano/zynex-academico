import type { Actor } from "../../../shared/kernel/actor";
import { InvalidSubmissionError, SubmissionBlockedError } from "../domain/submissions.errors";
import type { SubmissionsDeps } from "./submissions.deps";
import { submissionForTeacher } from "./teacher-submission-access";

/**
 * Corrección solicitada: nuevo plazo futuro e instrucciones. Se conservan todas las versiones y, por decisión del
 * usuario, también la nota anterior (Fase 3) hasta calificar la versión corregida.
 */
export class RequestRevisionUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, submissionId: string, input: { instructions: string; dueAt: string }): Promise<void> {
    await this.d.uow.run(async () => {
      const { submission, assignment } = await submissionForTeacher(this.d, actor, submissionId);
      // Decisión del usuario: los exámenes no admiten corrección; se rigen por sus intentos y fechas.
      if (assignment.submissionModes.includes("quiz")) {
        throw new SubmissionBlockedError("Los exámenes no admiten corrección; ajusta los intentos del examen.");
      }
      if (submission.versions.length === 0 || submission.status === "exempt") {
        throw new SubmissionBlockedError("Solo se puede pedir corrección de una entrega enviada.");
      }
      const now = this.d.clock.now();
      const dueAt = new Date(input.dueAt);
      if (dueAt.getTime() <= now.getTime())
        throw new InvalidSubmissionError("El nuevo plazo debe ser una fecha futura.");
      await this.d.submissions.setRevision(actor.institutionId, submission.id, {
        instructions: input.instructions.trim(),
        dueAt,
        requestedAt: now,
        requestedBy: actor.userId,
      });
      await this.d.submissions.setStatus(actor.institutionId, submission.id, "revision_requested");
      await this.d.notifier.notify(actor.institutionId, {
        userIds: [submission.studentId],
        text: `Tu docente solicitó correcciones en ${assignment.title}.`,
        link: `/mis-actividades/${assignment.id}`,
      });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "submission.revision_requested",
        entityType: "submission",
        entityId: submission.id,
        details: { dueAt: input.dueAt },
      });
    });
  }
}
