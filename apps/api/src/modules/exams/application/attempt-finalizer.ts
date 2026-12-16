import type { Assignment } from "../../assignments";
import { type Attempt, bestAttempt } from "../domain/attempt";
import { scoreAttempt } from "../domain/scoring";
import type { ExamsDeps } from "./exams.deps";
import type { Quiz } from "./ports/exam.repository.port";

/**
 * Cierra un intento (servicio de aplicación compartido por el envío manual, el automático y el barrido). Idempotente:
 * un intento ya enviado no se vuelve a procesar. Califica en el servidor, crea la versión con folio y guarda la nota
 * del **mejor** intento (decisión del usuario). Debe llamarse dentro de una transacción con el intento bloqueado.
 */
export class AttemptFinalizer {
  constructor(private readonly d: ExamsDeps) {}

  async finalize(
    attempt: Attempt,
    assignment: Assignment,
    quiz: Quiz,
    opts: { auto: boolean; now: Date },
  ): Promise<{ attempt: Attempt; receiptNumber: string; versionNumber: number }> {
    if (attempt.submittedAt) {
      const subs = await this.d.submissions.list(attempt.institutionId, {
        assignmentIds: [attempt.assignmentId],
        studentId: attempt.studentId,
      });
      const v = subs[0]?.versions.find((x) => x.number === attempt.versionNumber);
      return { attempt, receiptNumber: v?.receiptNumber ?? "", versionNumber: attempt.versionNumber ?? 0 };
    }
    // Enviado por tiempo: la hora oficial es el fin del intento (no la hora en que corrió el trabajo).
    const submittedAt =
      opts.auto && attempt.endsAt && attempt.endsAt.getTime() < opts.now.getTime() ? attempt.endsAt : opts.now;
    const result = scoreAttempt(quiz.questions, attempt.answers, quiz.settings.grading);
    const receipt = await this.d.submissions.recordQuizVersion(attempt.institutionId, {
      assignmentId: attempt.assignmentId,
      studentId: attempt.studentId,
      attemptId: attempt.id,
      late: attempt.late,
      submittedAt,
    });
    const done: Attempt = {
      ...attempt,
      submittedAt,
      autoSubmitted: opts.auto,
      scores: result.scores,
      totalMilli: result.totalMilli,
      pending: result.pending,
      versionNumber: receipt.versionNumber,
    };
    await this.d.attempts.saveResult(attempt.institutionId, done);
    await this.saveBestGrade(done, assignment, quiz, { userId: attempt.studentId }, opts.now);
    await this.d.audit.record({
      institutionId: attempt.institutionId,
      actorId: attempt.studentId,
      action: opts.auto ? "exam.auto_submitted" : "exam.submitted",
      entityType: "quiz_attempt",
      entityId: attempt.id,
      details: { number: attempt.number, total: result.totalMilli / 1000, pending: result.pending },
    });
    return { attempt: done, ...receipt };
  }

  /** Guarda como nota la del mejor intento enviado (pendiente si ese intento tiene preguntas por revisar). */
  async saveBestGrade(
    changed: Attempt,
    assignment: Assignment,
    quiz: Quiz,
    actor: { userId: string },
    now: Date,
    extra: { publish?: boolean; feedback?: string; privateNote?: string } = {},
  ): Promise<void> {
    const all = await this.d.attempts.list(changed.institutionId, {
      assignmentIds: [changed.assignmentId],
      studentId: changed.studentId,
    });
    const merged = all.map((a) => (a.id === changed.id ? changed : a));
    const best = bestAttempt(merged);
    if (!best || best.versionNumber === null || best.totalMilli === null) return;
    // La nota corresponde a todo el examen (cuenta el mejor intento): se liga a la última versión enviada para que un
    // intento posterior más bajo no la marque como «atrasada».
    const latestVersion = Math.max(...merged.map((a) => a.versionNumber ?? 0));
    // Si el docente ya tocó la nota, un intento del alumno no la publica ni la despublica (revisión de seguridad M2).
    const previous = await this.d.grades.teacherGrade(changed.institutionId, changed.assignmentId, changed.studentId);
    const teacherTouched = previous !== null && previous.gradedBy !== changed.studentId;
    const publish = extra.publish ?? (teacherTouched ? previous.published : quiz.settings.publish === "on_grade");
    await this.d.grades.saveQuizGrade(
      changed.institutionId,
      actor,
      {
        assignmentId: changed.assignmentId,
        studentId: changed.studentId,
        pointsMilli: best.totalMilli,
        gradedVersion: latestVersion,
        late: best.late,
        latePolicy: assignment.latePolicy,
        latePenaltyPct: assignment.latePenaltyPct,
        pending: best.pending,
        publish,
        title: assignment.title,
        feedback: extra.feedback,
        privateNote: extra.privateNote,
      },
      now,
    );
  }
}
