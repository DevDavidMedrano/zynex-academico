import type { Role } from "../../../shared/kernel/actor";
import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { PasswordHasher, TemporaryPasswordGenerator } from "./ports/password.port";
import type { UserAccountRepository } from "./ports/user-account.repository.port";

/** Roles que puede asignar el administrador de una escuela (nunca platform_admin). */
export type AssignableRole = Exclude<Role, "platform_admin">;

/** Contraseña temporal que se muestra una sola vez al administrador. */
export interface Credential {
  username: string;
  fullName: string;
  temporaryPassword: string;
}

export interface UserAdminDeps {
  users: UserAccountRepository;
  hasher: PasswordHasher;
  tempPasswords: TemporaryPasswordGenerator;
  clock: Clock;
  ids: IdGenerator;
  uow: UnitOfWork;
  audit: AuditTrail;
}
