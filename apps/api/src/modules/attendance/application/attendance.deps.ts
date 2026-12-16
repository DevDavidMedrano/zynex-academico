import type { Actor } from "../../../shared/kernel/actor";
import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { AttendanceCollaborators, AttendanceCourse, AttendanceRepository } from "./ports/attendance.port";

export interface AttendanceDeps {
  attendance: AttendanceRepository;
  collab: AttendanceCollaborators;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
}

/** Solo el docente de la clase (ajeno → 404). */
export async function courseOfTeacher(d: AttendanceDeps, actor: Actor, courseId: string): Promise<AttendanceCourse> {
  const [course] = await d.collab.courses(actor.institutionId, { courseIds: [courseId] });
  if (!course || actor.role !== "teacher" || course.teacherId !== actor.userId)
    throw new NotFoundError("Clase no encontrada.");
  return course;
}

/** Rango del periodo pedido: «all» = todo el ciclo; sin valor = periodo actual; periodo sin fechas = sin filtro. */
export async function termRange(d: AttendanceDeps, actor: Actor, termId: string | undefined) {
  if (termId === "all") return { from: null, to: null };
  const settings = await d.collab.settings(actor);
  const id = termId ?? settings.currentTermId;
  const term = (await d.collab.terms(actor)).find((t) => t.id === id);
  if (termId && !term) throw new NotFoundError("Periodo no encontrado.");
  return { from: term?.startsOn ?? null, to: term?.endsOn ?? null };
}
