import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { isExpired } from "../domain/attempt";
import type { AttemptFinalizer } from "./attempt-finalizer";
import type { ExamsDeps } from "./exams.deps";

/** Envío manual (irreversible). Si el tiempo ya se agotó, queda registrado como envío automático. Idempotente. */
export class SubmitAttemptUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(actor: Actor, attemptId: string) {
    await this.d.rateLimiter.consume(`exam-submit:${actor.userId}`, 20, 60);
    return this.d.uow.run(async () => {
      const attempt = await this.d.attempts.lockById(actor.institutionId, attemptId);
      if (!attempt || attempt.studentId !== actor.userId) throw new NotFoundError("Intento no encontrado.");
      const { assignment } = await this.d.assignments.forStudent(actor, attempt.assignmentId);
      const quiz = await this.d.quizzes.find(actor.institutionId, attempt.assignmentId);
      if (!quiz) throw new NotFoundError("Examen no encontrado.");
      const now = this.d.clock.now();
      const r = await this.finalizer.finalize(attempt, assignment, quiz, { auto: isExpired(attempt, now), now });
      return {
        receiptNumber: r.receiptNumber,
        versionNumber: r.versionNumber,
        submittedAt: (r.attempt.submittedAt ?? now).toISOString(),
        autoSubmitted: r.attempt.autoSubmitted,
        late: r.attempt.late,
      };
    });
  }
}
