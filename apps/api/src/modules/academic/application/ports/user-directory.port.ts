import type { Actor, Role } from "../../../../shared/kernel/actor";

export interface DirectoryUser {
  id: string;
  /** Matrícula normalizada (minúsculas). */
  username: string;
  /** Matrícula tal como se capturó. */
  displayUsername: string;
  fullName: string;
  role: Role;
  active: boolean;
}

export interface ProvisionedCredential {
  username: string;
  fullName: string;
  temporaryPassword: string;
}

/** Acceso a usuarios del módulo de identidad (lo conecta la raíz de composición). */
export interface UserDirectory {
  findByIds(institutionId: string, ids: readonly string[]): Promise<DirectoryUser[]>;
  findByUsername(institutionId: string, username: string): Promise<DirectoryUser | null>;
  /** Búsqueda en lote por matrícula normalizada (evita una consulta por fila en la importación). */
  findByUsernames(institutionId: string, usernames: readonly string[]): Promise<DirectoryUser[]>;
  /** Matrículas (normalizadas) ya usadas en cualquier escuela: el inicio de sesión es global. */
  takenUsernames(usernames: readonly string[]): Promise<Set<string>>;
  /** Normaliza una matrícula; lanza un error de validación si no es válida. */
  normalizeUsername(raw: string): string;
  provision(
    actor: Actor,
    input: { username: string; fullName: string; role: Exclude<Role, "platform_admin"> },
  ): Promise<ProvisionedCredential>;
}
