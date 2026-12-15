import type { Actor } from "../../../shared/kernel/actor";

export type CatalogKind = "group" | "subject";

export interface CatalogItem {
  id: string;
  institutionId: string;
  name: string;
}

/** Clase: materia × grupo × docente. */
export interface Course {
  id: string;
  institutionId: string;
  subjectId: string;
  groupId: string;
  teacherId: string;
}

/**
 * Quién puede ver una clase: el administrador de la escuela, su docente y sus alumnos inscritos.
 * La institución ya se filtró antes (los repositorios solo devuelven datos de la institución de la sesión).
 */
export function canViewCourse(actor: Actor, course: Course, isEnrolled: boolean): boolean {
  if (actor.role === "institution_admin") return true;
  if (actor.role === "teacher") return course.teacherId === actor.userId;
  if (actor.role === "student") return isEnrolled;
  return false;
}

/** Solo el administrador y el docente de la clase ven la lista de alumnos (datos de menores). */
export function canViewRoster(actor: Actor, course: Course): boolean {
  return actor.role === "institution_admin" || (actor.role === "teacher" && course.teacherId === actor.userId);
}

/** Los nombres se comparan sin importar mayúsculas ni espacios extremos («grupo a» = «Grupo A»). */
const comparable = (s: string) => s.normalize("NFC").trim().toLocaleLowerCase("es");
export const sameName = (a: string, b: string) => comparable(a) === comparable(b);
