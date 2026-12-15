/** Estado de los intentos fallidos de una clave (inicio de sesión de una matrícula o cambio de contraseña). */
export interface AttemptState {
  failures: number;
  lockedUntil: Date | null;
}

const MINUTE = 60_000;

/**
 * Bloqueo progresivo por cuenta: a los 5 fallos, 1 minuto; a partir de 10, 15 minutos por cada fallo adicional.
 * Complementa el límite por IP (que debe ser alto porque un salón entero comparte la IP pública de la escuela).
 */
export function afterFailure(state: AttemptState | null, now: Date): AttemptState {
  const failures = (state?.failures ?? 0) + 1;
  const lockMs = failures >= 10 ? 15 * MINUTE : failures >= 5 ? MINUTE : 0;
  return { failures, lockedUntil: lockMs > 0 ? new Date(now.getTime() + lockMs) : null };
}

export function isLocked(state: AttemptState | null, now: Date): boolean {
  return state?.lockedUntil != null && state.lockedUntil.getTime() > now.getTime();
}
