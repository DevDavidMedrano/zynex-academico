import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { AcademicDeps } from "./academic.deps";

export class UnenrollStudentUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, courseId: string, studentId: string): Promise<void> {
    assertRole(actor, "institution_admin");
    await this.d.uow.run(async () => {
      const removed = await this.d.courses.unenroll(actor.institutionId, courseId, studentId);
      if (!removed) throw new NotFoundError("El alumno no está inscrito en esta clase.");
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "course.student_unenrolled",
        entityType: "course",
        entityId: courseId,
        details: { studentId },
      });
    });
  }
}
