import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { NameTakenError } from "../domain/academic.errors";
import type { Course } from "../domain/course";
import type { AcademicDeps } from "./academic.deps";
import { assertActiveTeacher } from "./assert-teacher";

/** Asigna una materia a un grupo con su docente. Solo una clase por materia y grupo. */
export class CreateCourseUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, input: { subjectId: string; groupId: string; teacherId: string }): Promise<Course> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const [subject, group] = await Promise.all([
        this.d.catalog.findById("subject", actor.institutionId, input.subjectId),
        this.d.catalog.findById("group", actor.institutionId, input.groupId),
      ]);
      if (!subject) throw new NotFoundError("Materia no encontrada.");
      if (!group) throw new NotFoundError("Grupo no encontrado.");
      await assertActiveTeacher(this.d.directory, actor, input.teacherId);
      const all = await this.d.courses.listAll(actor.institutionId);
      if (all.some((c) => c.subjectId === subject.id && c.groupId === group.id)) {
        throw new NameTakenError(`${subject.name} ya está asignada al grupo ${group.name}.`);
      }
      const course: Course = { id: this.d.ids.next(), institutionId: actor.institutionId, ...input };
      await this.d.courses.insert(course);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "course.created",
        entityType: "course",
        entityId: course.id,
        details: { subject: subject.name, group: group.name, teacherId: input.teacherId },
      });
      return course;
    });
  }
}
