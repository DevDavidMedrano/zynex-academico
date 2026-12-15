import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { QuizLockedError } from "../domain/exams.errors";
import type { ExamsDeps } from "./exams.deps";

/** Solo se borra un examen sin intentos (la beta borraba resultados; aquí se protegen). */
export class DeleteExamUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor, id: string): Promise<void> {
    await this.d.uow.run(async () => {
      const { assignment } = await this.d.assignments.forTeacher(actor, id);
      if (assignment.evaluation !== "quiz") throw new NotFoundError("Examen no encontrado.");
      if ((await this.d.attempts.countForAssignment(actor.institutionId, id)) > 0) {
        throw new QuizLockedError("El examen ya tiene intentos y no se puede borrar.");
      }
      await this.d.assignments.deleteQuiz(actor, id);
    });
  }
}
