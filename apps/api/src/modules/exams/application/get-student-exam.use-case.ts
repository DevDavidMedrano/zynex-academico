import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { bestAttempt, canRevealAnswers, isExpired } from "../domain/attempt";
import type { AttemptFinalizer } from "./attempt-finalizer";
import type { ExamsDeps } from "./exams.deps";
import { decideStart } from "./start-rules";
import { toStudentQuestion } from "./to-exam-dto";

/**
 * Examen para el alumno: si hay intento en curso, sus preguntas (sin respuestas correctas) y el reloj del servidor;
 * si venció, se envía al leerlo. Resultados y respuestas correctas solo cuando corresponde (AGENTS §17).
 */
export class GetStudentExamUseCase {
  constructor(
    private readonly d: ExamsDeps,
    private readonly finalizer: AttemptFinalizer,
  ) {}

  async execute(actor: Actor, assignmentId: string) {
    const { assignment, view } = await this.d.assignments.forStudent(actor, assignmentId);
    if (assignment.evaluation !== "quiz") throw new NotFoundError("Examen no encontrado.");
    const quiz = await this.d.quizzes.find(actor.institutionId, assignmentId);
    if (!quiz) throw new NotFoundError("Examen no encontrado.");
    const now = this.d.clock.now();

    // Envío perezoso: si el intento en curso ya venció, se envía ahora con lo guardado.
    const open = (
      await this.d.attempts.list(actor.institutionId, { assignmentIds: [assignmentId], studentId: actor.userId })
    ).find((a) => !a.submittedAt);
    if (open && isExpired(open, now)) {
      await this.d.uow.run(async () => {
        const locked = await this.d.attempts.lockById(actor.institutionId, open.id);
        if (locked && !locked.submittedAt) await this.finalizer.finalize(locked, assignment, quiz, { auto: true, now });
      });
    }

    const [attempts, [submission], gradeViews, scale] = await Promise.all([
      this.d.attempts.list(actor.institutionId, { assignmentIds: [assignmentId], studentId: actor.userId }),
      this.d.submissions.list(actor.institutionId, { assignmentIds: [assignmentId], studentId: actor.userId }),
      this.d.grades.views(actor, new Map([[assignmentId, assignment.maxPointsMilli]]), actor.userId),
      this.d.grades.scale(actor),
    ]);
    const exempt = submission?.status === "exempt";
    const grade = exempt ? undefined : gradeViews.find((g) => g.published);
    const inProgress = attempts.find((a) => !a.submittedAt) ?? null;
    const done = attempts.filter((a) => a.submittedAt).sort((a, b) => a.number - b.number);
    const max = assignment.maxPointsMilli;
    const best = bestAttempt(done);
    const reveal = !!best && canRevealAnswers(quiz.settings.showAnswers, !!grade, assignment, now);
    const decision = decideStart(assignment, submission, now);

    return {
      assignment: view,
      settings: { durationMinutes: quiz.settings.durationMinutes, showAnswers: quiz.settings.showAnswers },
      questions: quiz.questions.length,
      maxPoints: fromMilli(max),
      attemptsUsed: done.length,
      decision,
      inProgress: inProgress
        ? {
            attemptId: inProgress.id,
            number: inProgress.number,
            startedAt: inProgress.startedAt.toISOString(),
            endsAt: inProgress.endsAt?.toISOString() ?? null,
            serverNow: now.toISOString(),
            questions: inProgress.questionOrder.flatMap((id) => {
              const q = quiz.questions.find((x) => x.id === id);
              return q ? [toStudentQuestion(q, inProgress.optionOrder[id])] : [];
            }),
            answers: inProgress.answers,
          }
        : null,
      attempts: done.map((a) => ({
        number: a.number,
        submittedAt: (a.submittedAt as Date).toISOString(),
        autoSubmitted: a.autoSubmitted,
        late: a.late,
        receiptNumber: submission?.versions.find((v) => v.number === a.versionNumber)?.receiptNumber ?? null,
        value:
          grade && a.totalMilli !== null && max > 0 && !a.pending
            ? (a.totalMilli / max) *
              scale *
              (a.late && assignment.latePolicy === "penalize" ? 1 - assignment.latePenaltyPct / 100 : 1)
            : null,
        pending: a.pending,
      })),
      grade: grade ? { value: grade.value, penaltyPct: grade.penaltyPct, feedback: grade.feedback } : null,
      review:
        reveal && best
          ? quiz.questions.map((q) => ({
              questionId: q.id,
              type: q.type,
              text: q.text,
              points: fromMilli(q.pointsMilli),
              // La guía y las palabras clave nunca se muestran al alumno.
              options: q.options.map((o) => ({ id: o.id, text: o.text, correct: o.correct })),
              answer: best.answers[q.id] ?? null,
              earned: best.scores?.[q.id] == null ? null : fromMilli(best.scores[q.id] as number),
            }))
          : null,
      reviewNote: reveal
        ? null
        : quiz.settings.showAnswers === "never"
          ? "Tu docente decidió no mostrar las respuestas correctas."
          : done.length > 0
            ? "Las respuestas correctas se mostrarán cuando tu nota esté publicada y el examen haya cerrado para todos."
            : null,
    };
  }
}
