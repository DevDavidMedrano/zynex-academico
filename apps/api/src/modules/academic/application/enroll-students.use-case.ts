import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { InvalidStudentError } from "../domain/academic.errors";
import type { AcademicDeps } from "./academic.deps";

/** Inscribe alumnos activos de la misma escuela. Las inscripciones que ya existen se ignoran. */
export class EnrollStudentsUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, courseId: string, studentIds: readonly string[]): Promise<{ enrolled: number }> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const course = await this.d.courses.findById(actor.institutionId, courseId);
      if (!course) throw new NotFoundError("Clase no encontrada.");
      const unique = [...new Set(studentIds)];
      const found = await this.d.directory.findByIds(actor.institutionId, unique);
      const valid = new Set(found.filter((u) => u.role === "student" && u.active).map((u) => u.id));
      const invalid = unique.filter((id) => !valid.has(id));
      if (invalid.length > 0) {
        throw new InvalidStudentError("Algunos alumnos no existen o no están activos.", { studentIds: invalid });
      }
      const enrolled = await this.d.courses.enroll(actor.institutionId, courseId, unique);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "course.students_enrolled",
        entityType: "course",
        entityId: courseId,
        details: { studentIds: unique, enrolled },
      });
      return { enrolled };
    });
  }
}
