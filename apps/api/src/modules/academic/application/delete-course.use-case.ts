import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { InUseError } from "../domain/academic.errors";
import type { AcademicDeps } from "./academic.deps";

/** Solo se borra una clase sin alumnos inscritos (evita perder datos por error). */
export class DeleteCourseUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, courseId: string): Promise<void> {
    assertRole(actor, "institution_admin");
    await this.d.uow.run(async () => {
      const course = await this.d.courses.findById(actor.institutionId, courseId);
      if (!course) throw new NotFoundError("Clase no encontrada.");
      const n = await this.d.courses.countEnrollments(actor.institutionId, courseId);
      if (n > 0) throw new InUseError(`No se puede borrar: la clase tiene ${n} alumno(s) inscrito(s).`);
      await this.d.courses.delete(actor.institutionId, courseId);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "course.deleted",
        entityType: "course",
        entityId: courseId,
      });
    });
  }
}
