import type { Role } from "../../../shared/kernel/actor";
import { InvalidUsernameError, WeakPasswordError } from "./identity.errors";

export interface UserAccount {
  id: string;
  institutionId: string;
  /** Matrícula o número de empleado normalizado (minúsculas): es el usuario para iniciar sesión. */
  username: string;
  /** Matrícula tal como la captura la escuela (para mostrar). */
  displayUsername: string;
  fullName: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
}

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

/** La matrícula se compara sin importar mayúsculas: «ZX-2026-0001» y «zx-2026-0001» son la misma cuenta. */
export function normalizeUsername(raw: string): string {
  const username = raw.trim().toLowerCase();
  if (!USERNAME_RE.test(username)) {
    throw new InvalidUsernameError(
      "La matrícula debe tener de 3 a 30 caracteres: letras, números, punto, guion o guion bajo.",
      { username: raw },
    );
  }
  return username;
}

/** Política de contraseñas: 8 a 128 caracteres, con al menos una letra y un número. */
export function assertPasswordPolicy(password: string): void {
  const ok = password.length >= 8 && password.length <= 128 && /[A-Za-z]/.test(password) && /\d/.test(password);
  if (!ok) throw new WeakPasswordError("La contraseña debe tener al menos 8 caracteres, con letras y números.");
}

/**
 * Correo interno obligatorio para la librería de sesiones. Usa el dominio reservado `.invalid`, que nunca recibe correo.
 */
export function internalEmailFor(username: string, institutionId: string): string {
  return `${username}@${institutionId}.zynex.invalid`;
}
