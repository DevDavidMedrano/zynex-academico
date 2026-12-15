import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { type Attempt, acceptsAnswers } from "../domain/attempt";
import { AttemptClosedError, InvalidQuizError } from "../domain/exams.errors";
import type { Answer } from "../domain/scoring";
import type { AttemptFinalizer } from "./attempt-finalizer";
import type { ExamsDeps } from "./exams.deps";

/**
 * Guardado automático de respuestas mientras se presenta. Se aceptan hasta el fin del servidor (más una gracia por
 * latencia); después, el intento se envía con lo último guardado y la petición se rechaza.
 */
export class SaveAnswersUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(actor: Actor, attemptId: string, answers: Record<string, Answer>): Promise<{ savedAt: string }> {
    await this.d.rateLimiter.consume(`exam-save:${actor.userId}`, 120, 60);
    const result = await this.d.uow.run(async () => {
      const attempt = await this.d.attempts.lockById(actor.institutionId, attemptId);
      if (!attempt || attempt.studentId !== actor.userId) throw new NotFoundError("Intento no encontrado.");
      // Sigue siendo destinatario y el examen sigue visible (baja del grupo, examen pasado a borrador…).
      await this.d.assignments.forStudent(actor, attempt.assignmentId);
      const now = this.d.clock.now();
      if (!acceptsAnswers(attempt, now)) {
        // Se envía y se confirma la transacción; el error se lanza después (si no, se desharía el envío).
        if (!attempt.submittedAt) await this.closeExpired(actor, attempt, now);
        return { closed: true as const };
      }
      const quiz = await this.d.quizzes.find(actor.institutionId, attempt.assignmentId);
      if (!quiz) throw new NotFoundError("Examen no encontrado.");
      const clean: Record<string, Answer> = {};
      for (const [qid, value] of Object.entries(answers)) {
        const q = quiz.questions.find((x) => x.id === qid);
        if (!q) throw new InvalidQuizError("Una respuesta no corresponde a ninguna pregunta.");
        const optionIds = new Set(q.options.map((o) => o.id));
        if (q.type === "open") {
          if (typeof value !== "string") throw new InvalidQuizError("Respuesta no válida.");
          if (value.trim()) clean[qid] = value;
        } else if (q.type === "single") {
          if (typeof value !== "string" || !optionIds.has(value)) throw new InvalidQuizError("Opción no válida.");
          clean[qid] = value;
        } else {
          if (!Array.isArray(value) || value.some((v) => !optionIds.has(v)))
            throw new InvalidQuizError("Opción no válida.");
          if (value.length) clean[qid] = [...new Set(value)];
        }
      }
      await this.d.attempts.saveAnswers(actor.institutionId, attempt.id, clean);
      return { closed: false as const, savedAt: now.toISOString() };
    });
    if (result.closed) {
      throw new AttemptClosedError("El tiempo del examen terminó. Se envió con tus últimas respuestas guardadas.");
    }
    return { savedAt: result.savedAt };
  }

  private async closeExpired(actor: Actor, attempt: Attempt, now: Date) {
    const { assignment } = await this.d.assignments.forStudent(actor, attempt.assignmentId);
    const quiz = await this.d.quizzes.find(actor.institutionId, attempt.assignmentId);
    if (quiz) await this.finalizer.finalize(attempt, assignment, quiz, { auto: true, now });
  }
}
