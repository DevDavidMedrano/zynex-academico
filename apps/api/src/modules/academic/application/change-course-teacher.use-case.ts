import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { AcademicDeps } from "./academic.deps";
import { assertActiveTeacher } from "./assert-teacher";

export class ChangeCourseTeacherUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, courseId: string, teacherId: string): Promise<void> {
    assertRole(actor, "institution_admin");
    await this.d.uow.run(async () => {
      const course = await this.d.courses.findById(actor.institutionId, courseId);
      if (!course) throw new NotFoundError("Clase no encontrada.");
      await assertActiveTeacher(this.d.directory, actor, teacherId);
      await this.d.courses.updateTeacher(actor.institutionId, courseId, teacherId);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "course.teacher_changed",
        entityType: "course",
        entityId: courseId,
        details: { from: course.teacherId, to: teacherId },
      });
    });
  }
}
