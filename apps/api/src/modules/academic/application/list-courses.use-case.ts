import type { Actor } from "../../../shared/kernel/actor";
import type { CourseRepository, CourseView } from "./ports/academic.repository.port";

/** Admin: todas las clases. Docente: las que imparte («Mis grupos»). Alumno: en las que está inscrito («Mis materias»). */
export class ListCoursesUseCase {
  constructor(private readonly courses: CourseRepository) {}

  execute(actor: Actor): Promise<CourseView[]> {
    switch (actor.role) {
      case "institution_admin":
        return this.courses.listViews(actor.institutionId, {});
      case "teacher":
        return this.courses.listViews(actor.institutionId, { teacherId: actor.userId });
      case "student":
        return this.courses.listViews(actor.institutionId, { studentId: actor.userId });
      default:
        return Promise.resolve([]);
    }
  }
}
