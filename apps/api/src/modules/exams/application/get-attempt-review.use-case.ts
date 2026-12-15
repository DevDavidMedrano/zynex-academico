import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { scoreQuestion } from "../domain/scoring";
import type { ExamsDeps } from "./exams.deps";
import { toTeacherQuestion } from "./to-exam-dto";

/** Intento completo para revisar (docente): respuestas, correctas, sugerencias y puntajes guardados. */
export class GetAttemptReviewUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor, attemptId: string) {
    const attempt = await this.d.attempts.findById(actor.institutionId, attemptId);
    if (!attempt) throw new NotFoundError("Intento no encontrado.");
    const { assignment } = await this.d.assignments.forTeacher(actor, attempt.assignmentId);
    const quiz = await this.d.quizzes.find(actor.institutionId, attempt.assignmentId);
    if (!quiz) throw new NotFoundError("Examen no encontrado.");
    const names = await this.d.people.names(actor.institutionId, [attempt.studentId]);
    const grade = await this.d.grades.teacherGrade(actor.institutionId, attempt.assignmentId, attempt.studentId);
    return {
      attempt: {
        id: attempt.id,
        number: attempt.number,
        student: {
          id: attempt.studentId,
          fullName: names.get(attempt.studentId)?.fullName ?? "",
          username: names.get(attempt.studentId)?.username ?? "",
        },
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        autoSubmitted: attempt.autoSubmitted,
        late: attempt.late,
        pending: attempt.pending,
        total: attempt.totalMilli === null ? null : fromMilli(attempt.totalMilli),
      },
      maxPoints: fromMilli(assignment.maxPointsMilli),
      questions: quiz.questions.map((q) => {
        const suggested = scoreQuestion(q, attempt.answers[q.id], quiz.settings.grading);
        const saved = attempt.scores?.[q.id];
        return {
          ...toTeacherQuestion(q),
          answer: attempt.answers[q.id] ?? null,
          suggested: suggested === null ? null : fromMilli(suggested),
          score: saved === null || saved === undefined ? null : fromMilli(saved),
        };
      }),
      grade: grade ? { feedback: grade.feedback, privateNote: grade.privateNote, published: grade.published } : null,
    };
  }
}
