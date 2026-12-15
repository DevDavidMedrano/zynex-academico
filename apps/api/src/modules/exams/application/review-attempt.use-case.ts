import type { Actor } from "../../../shared/kernel/actor";
import { toMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { InvalidQuizError } from "../domain/exams.errors";
import type { AttemptFinalizer } from "./attempt-finalizer";
import type { ExamsDeps } from "./exams.deps";

/**
 * Revisión del docente: puntos por pregunta (todas obligatorias, recortadas a [0, puntos]), retroalimentación,
 * observación privada y publicar o guardar borrador. La nota sigue siendo la del mejor intento.
 */
export class ReviewAttemptUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(
    actor: Actor,
    attemptId: string,
    input: { scores: Record<string, number>; feedback: string; privateNote: string; publish: boolean },
  ): Promise<void> {
    await this.d.uow.run(async () => {
      const attempt = await this.d.attempts.lockById(actor.institutionId, attemptId);
      if (!attempt) throw new NotFoundError("Intento no encontrado.");
      const { assignment } = await this.d.assignments.forTeacher(actor, attempt.assignmentId);
      if (!attempt.submittedAt) throw new InvalidQuizError("El intento todavía no se envía.");
      const quiz = await this.d.quizzes.find(actor.institutionId, attempt.assignmentId);
      if (!quiz) throw new NotFoundError("Examen no encontrado.");
      const scores: Record<string, number> = {};
      let total = 0;
      for (const q of quiz.questions) {
        const raw = input.scores[q.id];
        if (raw === undefined) throw new InvalidQuizError("Asigna puntaje a todas las preguntas.");
        const v = Math.min(Math.max(toMilli(raw), 0), q.pointsMilli);
        scores[q.id] = v;
        total += v;
      }
      const reviewed = { ...attempt, scores, totalMilli: total, pending: false };
      await this.d.attempts.saveResult(actor.institutionId, reviewed);
      await this.finalizer.saveBestGrade(reviewed, assignment, quiz, actor, this.d.clock.now(), {
        publish: input.publish,
        feedback: input.feedback.trim(),
        privateNote: input.privateNote.trim(),
      });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "exam.attempt_reviewed",
        entityType: "quiz_attempt",
        entityId: attempt.id,
        details: {
          before: attempt.totalMilli === null ? null : attempt.totalMilli / 1000,
          after: total / 1000,
          publish: input.publish,
        },
      });
    });
  }
}
