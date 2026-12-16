import type { Actor } from "../../../shared/kernel/actor";

/**
 * Mensajes solo entre docente y alumno de sus grupos (AGENTS §17): el hilo (clase, alumno) lo pueden leer y escribir el
 * docente de esa clase y el propio alumno, siempre que esté inscrito.
 */
export function canUseThread(
  actor: Pick<Actor, "userId" | "role">,
  course: { teacherId: string },
  studentId: string,
  enrolled: boolean,
): boolean {
  if (!enrolled) return false;
  if (actor.role === "teacher") return course.teacherId === actor.userId;
  if (actor.role === "student") return actor.userId === studentId;
  return false;
}

/** Quién puede publicar un aviso: el docente en una clase suya; el administrador, institucionales. */
export function canPublishAnnouncement(
  actor: Pick<Actor, "userId" | "role">,
  course: { teacherId: string } | null,
): boolean {
  if (course === null) return actor.role === "institution_admin";
  return actor.role === "teacher" && course.teacherId === actor.userId;
}
