import { ForbiddenError } from "./domain-error";

export type Role = "student" | "teacher" | "institution_admin" | "platform_admin";

/** Quién hace la petición. Siempre sale de la sesión del servidor, nunca del cuerpo de la petición. */
export interface Actor {
  userId: string;
  institutionId: string;
  role: Role;
}

/** Permiso por rol. La autorización a nivel de recurso (su grupo, sus datos) la hace cada caso de uso. */
export function assertRole(actor: Actor, ...allowed: Role[]): void {
  if (!allowed.includes(actor.role)) {
    throw new ForbiddenError("No tienes permiso para realizar esta acción.");
  }
}
