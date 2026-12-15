import type { Clock } from "../../../shared/kernel/clock";
import { RateLimitedError } from "../../../shared/kernel/domain-error";
import { afterFailure, isLocked } from "../domain/attempt-throttle";
import type { AttemptThrottleRepository } from "./ports/attempt-throttle.repository.port";

/** Servicio de aplicación compartido por el inicio de sesión y el cambio de contraseña (bloqueo por cuenta). */
export class AttemptLimiter {
  constructor(
    private readonly repo: AttemptThrottleRepository,
    private readonly clock: Clock,
  ) {}

  async assertAllowed(key: string): Promise<void> {
    if (isLocked(await this.repo.get(key), this.clock.now())) {
      throw new RateLimitedError("Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
    }
  }

  async recordFailure(key: string): Promise<void> {
    await this.repo.save(key, afterFailure(await this.repo.get(key), this.clock.now()));
  }

  async reset(key: string): Promise<void> {
    await this.repo.reset(key);
  }
}

export const signInKey = (normalizedUsername: string) => `login:${normalizedUsername}`;
export const passwordChangeKey = (userId: string) => `password:${userId}`;
