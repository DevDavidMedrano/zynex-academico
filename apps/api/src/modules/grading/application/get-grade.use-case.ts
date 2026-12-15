import type { Actor } from "../../../shared/kernel/actor";
import type { GradingDeps } from "./grading.deps";
import { toGradeDto } from "./to-grade-dto";

/** Nota actual de un alumno en una actividad (docente de la clase; incluye borrador y observación privada). */
export class GetGradeUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, assignmentId: string, studentId: string) {
    const { assignment } = await this.d.assignments.forTeacher(actor, assignmentId);
    const grade = await this.d.grades.findOne(actor.institutionId, assignmentId, studentId);
    const { gradeScale } = await this.d.settings.get(actor);
    return { grade: grade ? toGradeDto(grade, assignment.maxPointsMilli, gradeScale) : null };
  }
}
