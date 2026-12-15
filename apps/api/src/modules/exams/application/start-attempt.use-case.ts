import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { ANSWER_GRACE_MS, type Attempt, attemptDeadline, isExpired, isLateStart } from "../domain/attempt";
import { AttemptNotAllowedError } from "../domain/exams.errors";
import type { AttemptFinalizer } from "./attempt-finalizer";
import { EXAM_AUTO_SUBMIT_JOB, type ExamsDeps } from "./exams.deps";
import { decideStart } from "./start-rules";

/**
 * Inicia (o reanuda) un intento. El fin lo fija el servidor y se programa el envío automático. Si hay un intento
 * en curso, se reanuda con el mismo reloj y orden; si ya venció, se envía y se evalúa de nuevo si puede iniciar otro.
 */
export class StartAttemptUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(actor: Actor, assignmentId: string): Promise<{ attemptId: string }> {
    const { assignment } = await this.d.assignments.forStudent(actor, assignmentId);
    if (assignment.evaluation !== "quiz") throw new NotFoundError("Examen no encontrado.");
    await this.d.rateLimiter.consume(`exam-start:${actor.userId}`, 10, 60);
    const quiz = await this.d.quizzes.find(actor.institutionId, assignmentId);
    if (!quiz) throw new NotFoundError("Examen no encontrado.");

    // Primero se envía (y confirma) un intento vencido; después, en otra transacción, se decide si puede iniciar otro.
    // Así un rechazo posterior no deshace el envío automático.
    const resumed = await this.d.uow.run(async () => {
      await this.d.attempts.lockForStudent(assignmentId, actor.userId);
      const now = this.d.clock.now();
      const open = (
        await this.d.attempts.list(actor.institutionId, { assignmentIds: [assignmentId], studentId: actor.userId })
      ).find((a) => !a.submittedAt);
      if (!open) return null;
      const locked = await this.d.attempts.lockById(actor.institutionId, open.id);
      if (!locked || locked.submittedAt) return null;
      if (!isExpired(locked, now)) return locked;
      await this.finalizer.finalize(locked, assignment, quiz, { auto: true, now });
      return null;
    });
    if (resumed) return { attemptId: resumed.id };

    const attempt = await this.d.uow.run(async () => {
      await this.d.attempts.lockForStudent(assignmentId, actor.userId);
      const now = this.d.clock.now();
      const mine = await this.d.attempts.list(actor.institutionId, {
        assignmentIds: [assignmentId],
        studentId: actor.userId,
      });
      const open = mine.find((a) => !a.submittedAt);
      if (open) return open;
      const [submission] = await this.d.submissions.list(actor.institutionId, {
        assignmentIds: [assignmentId],
        studentId: actor.userId,
      });
      const decision = decideStart(assignment, submission, now);
      if (!decision.allowed) throw new AttemptNotAllowedError(decision.message, { reason: decision.reason });

      const order = quiz.settings.shuffle
        ? this.d.random.shuffle(quiz.questions.map((q) => q.id))
        : quiz.questions.map((q) => q.id);
      const optionOrder = Object.fromEntries(
        quiz.questions.map((q) => {
          const ids = q.options.map((o) => o.id);
          return [q.id, quiz.settings.shuffle ? this.d.random.shuffle(ids) : ids];
        }),
      );
      const created: Attempt = {
        id: this.d.ids.next(),
        institutionId: actor.institutionId,
        assignmentId,
        studentId: actor.userId,
        number: Math.max(0, ...mine.map((a) => a.number)) + 1,
        startedAt: now,
        endsAt: attemptDeadline(now, quiz.settings.durationMinutes, assignment),
        submittedAt: null,
        autoSubmitted: false,
        late: isLateStart(now, assignment.dueAt),
        answers: {},
        questionOrder: order,
        optionOrder,
        scores: null,
        totalMilli: null,
        pending: false,
        versionNumber: null,
      };
      await this.d.attempts.insert(created);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "exam.started",
        entityType: "quiz_attempt",
        entityId: created.id,
        details: { number: created.number, endsAt: created.endsAt?.toISOString() ?? null, late: created.late },
      });
      return created;
    });
    if (attempt.endsAt) {
      await this.d.jobs.schedule(
        EXAM_AUTO_SUBMIT_JOB,
        { attemptId: attempt.id, institutionId: actor.institutionId },
        new Date(attempt.endsAt.getTime() + ANSWER_GRACE_MS),
        attempt.id,
      );
    }
    return { attemptId: attempt.id };
  }
}
