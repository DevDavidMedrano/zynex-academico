import { isExpired } from "../domain/attempt";
import type { AttemptFinalizer } from "./attempt-finalizer";
import type { ExamsDeps } from "./exams.deps";

/**
 * Envío automático al agotarse el tiempo (trabajo programado de pg-boss y barrido de respaldo cada minuto).
 * Idempotente: si el intento ya se envió o aún no vence, no hace nada.
 */
export class AutoSubmitUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(institutionId: string, attemptId: string): Promise<boolean> {
    return this.d.uow.run(async () => {
      const attempt = await this.d.attempts.lockById(institutionId, attemptId);
      const now = this.d.clock.now();
      if (!attempt || attempt.submittedAt || !isExpired(attempt, now)) return false;
      const assignment = await this.d.assignments.findForJob(institutionId, attempt.assignmentId);
      const quiz = await this.d.quizzes.find(institutionId, attempt.assignmentId);
      if (!assignment || !quiz) return false;
      await this.finalizer.finalize(attempt, assignment, quiz, { auto: true, now });
      return true;
    });
  }
}
