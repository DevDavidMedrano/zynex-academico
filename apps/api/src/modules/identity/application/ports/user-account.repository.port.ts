import type { Role } from "../../../../shared/kernel/actor";
import type { UserAccount } from "../../domain/user-account";

export interface UserListFilter {
  role?: Role;
  q?: string;
  active?: boolean;
}

export interface Page {
  page: number;
  pageSize: number;
}

export interface UserAccountRepository {
  findById(institutionId: string, id: string): Promise<UserAccount | null>;
  findByIds(institutionId: string, ids: readonly string[]): Promise<UserAccount[]>;
  findByUsername(institutionId: string, username: string): Promise<UserAccount | null>;
  /** Comprueba en todas las instituciones (la matrícula es el usuario de acceso y debe ser única). */
  usernameExists(username: string): Promise<boolean>;
  /** De la lista, las matrículas que ya existen en cualquier institución. */
  existingUsernames(usernames: readonly string[]): Promise<string[]>;
  /** Excluye siempre a `platform_admin`. `total` es el conteo con filtros, sin paginar. */
  list(institutionId: string, filter: UserListFilter, page: Page): Promise<{ items: UserAccount[]; total: number }>;
  findByUsernames(institutionId: string, usernames: readonly string[]): Promise<UserAccount[]>;
  countActiveAdmins(institutionId: string): Promise<number>;
  /** Ids de usuarios activos de la escuela con esos roles (destinatarios de avisos institucionales). */
  activeIds(institutionId: string, roles: readonly Role[]): Promise<string[]>;
  create(account: UserAccount, email: string, passwordHash: string): Promise<void>;
  update(account: UserAccount): Promise<void>;
  getPasswordHash(userId: string): Promise<string | null>;
  setPassword(userId: string, passwordHash: string, mustChangePassword: boolean): Promise<void>;
  /** Cierra todas las sesiones del usuario (al desactivarlo o restablecer su contraseña). */
  revokeSessions(userId: string, options?: { except?: string }): Promise<void>;
}
