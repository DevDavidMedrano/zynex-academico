import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { canViewCourse, canViewRoster } from "../domain/course";
import type { AcademicDeps } from "./academic.deps";
import type { CourseView } from "./ports/academic.repository.port";

export interface CourseDetail extends CourseView {
  students: { id: string; fullName: string; username: string; active: boolean }[];
}

/** Detalle de una clase. Si el usuario no tiene acceso responde 404 (no revela que la clase existe). */
export class GetCourseDetailUseCase {
  constructor(private readonly d: Pick<AcademicDeps, "courses" | "directory">) {}

  async execute(actor: Actor, courseId: string): Promise<CourseDetail> {
    const course = await this.d.courses.findById(actor.institutionId, courseId);
    const enrolled = course ? await this.d.courses.isEnrolled(actor.institutionId, courseId, actor.userId) : false;
    if (!course || !canViewCourse(actor, course, enrolled)) throw new NotFoundError("Clase no encontrada.");

    const [view] = (await this.d.courses.listViews(actor.institutionId, {})).filter((v) => v.id === courseId);
    if (!view) throw new NotFoundError("Clase no encontrada.");
    if (!canViewRoster(actor, course)) return { ...view, students: [] };

    const ids = await this.d.courses.listEnrolledStudentIds(actor.institutionId, courseId);
    const students = (await this.d.directory.findByIds(actor.institutionId, ids))
      .map(({ id, fullName, displayUsername, active }) => ({ id, fullName, username: displayUsername, active }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "es"));
    return { ...view, students };
  }
}
