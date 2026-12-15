import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { ExamsDeps } from "./exams.deps";
import { toTeacherQuestion } from "./to-exam-dto";

/** Examen completo para su docente (incluye respuestas correctas, claves y guía). */
export class GetTeacherExamUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor, id: string) {
    await this.d.assignments.forTeacher(actor, id);
    const quiz = await this.d.quizzes.find(actor.institutionId, id);
    if (!quiz) throw new NotFoundError("Examen no encontrado.");
    const attempts = await this.d.attempts.countForAssignment(actor.institutionId, id);
    return {
      assignment: await this.d.assignments.teacherDto(actor, id),
      settings: quiz.settings,
      questions: quiz.questions.map(toTeacherQuestion),
      locked: attempts > 0,
      attempts,
    };
  }
}
