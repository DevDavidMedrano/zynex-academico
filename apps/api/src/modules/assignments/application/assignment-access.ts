import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { type Assignment, isRecipient, isVisible } from "../domain/assignment";
import type { AssignmentsDeps } from "./assignments.deps";
import type { CourseRef } from "./ports/collaborators.port";

const notFound = () => new NotFoundError("Actividad no encontrada.");

/**
 * Autorización por recurso de las actividades (servicio de aplicación compartido por los casos de uso y por el módulo
 * de entregas). Acceso ajeno → 404, sin revelar que la actividad existe.
 */
export class AssignmentAccess {
  constructor(private readonly d: Pick<AssignmentsDeps, "assignments" | "courses" | "clock">) {}

  /** El docente de la clase. */
  async forTeacher(actor: Actor, id: string): Promise<{ assignment: Assignment; course: CourseRef }> {
    if (actor.role !== "teacher") throw notFound();
    const assignment = await this.d.assignments.findById(actor.institutionId, id);
    if (!assignment) throw notFound();
    const [course] = await this.d.courses.courses(actor.institutionId, { courseIds: [assignment.courseId] });
    if (!course || course.teacherId !== actor.userId) throw notFound();
    return { assignment, course };
  }

  /** Un alumno inscrito y destinatario, solo si la actividad ya es visible. */
  async forStudent(actor: Actor, id: string): Promise<{ assignment: Assignment; course: CourseRef }> {
    if (actor.role !== "student") throw notFound();
    const assignment = await this.d.assignments.findById(actor.institutionId, id);
    if (!assignment || !isVisible(assignment, this.d.clock.now())) throw notFound();
    const enrolled = await this.d.courses.isEnrolled(actor.institutionId, assignment.courseId, actor.userId);
    if (!isRecipient(assignment, actor.userId, enrolled)) throw notFound();
    const [course] = await this.d.courses.courses(actor.institutionId, { courseIds: [assignment.courseId] });
    if (!course) throw notFound();
    return { assignment, course };
  }

  /** Actividades visibles para el alumno (de sus clases y de las que es destinatario). */
  async listForStudent(actor: Actor, courseId?: string): Promise<{ assignment: Assignment; course: CourseRef }[]> {
    if (actor.role !== "student") return [];
    const courses = (await this.d.courses.courses(actor.institutionId, { studentId: actor.userId })).filter(
      (c) => !courseId || c.id === courseId,
    );
    const byId = new Map(courses.map((c) => [c.id, c]));
    const now = this.d.clock.now();
    const list = await this.d.assignments.list(actor.institutionId, { courseIds: [...byId.keys()] });
    return list
      .filter((a) => isVisible(a, now) && isRecipient(a, actor.userId, true))
      .map((assignment) => ({ assignment, course: byId.get(assignment.courseId) as CourseRef }));
  }

  async recipientIdsById(institutionId: string, assignmentId: string): Promise<string[]> {
    const assignment = await this.d.assignments.findById(institutionId, assignmentId);
    return assignment ? this.recipientIds(institutionId, assignment) : [];
  }

  /** Alumnos destinatarios actuales: inscritos en la clase (y elegidos, si es para alumnos específicos). */
  async recipientIds(institutionId: string, assignment: Assignment): Promise<string[]> {
    const enrolled = await this.d.courses.enrolledStudentIds(institutionId, assignment.courseId);
    return enrolled.filter((id) => isRecipient(assignment, id, true));
  }
}
