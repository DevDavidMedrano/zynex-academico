import type { Actor } from "../../../shared/kernel/actor";
import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import { InvalidCurrentPasswordError } from "../domain/identity.errors";
import { assertPasswordPolicy } from "../domain/user-account";
import { type AttemptLimiter, passwordChangeKey } from "./attempt-limiter";
import type { PasswordHasher } from "./ports/password.port";
import type { UserAccountRepository } from "./ports/user-account.repository.port";

interface Deps {
  users: UserAccountRepository;
  hasher: PasswordHasher;
  uow: UnitOfWork;
  audit: AuditTrail;
  limiter: AttemptLimiter;
}

/**
 * Cambio de la propia contraseña (obligatorio en el primer ingreso). Cierra las demás sesiones del usuario
 * (alguien pudo entrar con la contraseña temporal) y limita los intentos con la contraseña actual incorrecta.
 */
export class ChangeOwnPasswordUseCase {
  constructor(private readonly d: Deps) {}

  async execute(
    actor: Actor,
    input: { currentPassword: string; newPassword: string; currentSessionId: string },
  ): Promise<void> {
    assertPasswordPolicy(input.newPassword);
    const key = passwordChangeKey(actor.userId);
    await this.d.limiter.assertAllowed(key);
    const hash = await this.d.users.getPasswordHash(actor.userId);
    if (!hash || !(await this.d.hasher.verify(hash, input.currentPassword))) {
      await this.d.limiter.recordFailure(key);
      throw new InvalidCurrentPasswordError("La contraseña actual no es correcta.");
    }
    const newHash = await this.d.hasher.hash(input.newPassword);
    await this.d.uow.run(async () => {
      await this.d.users.setPassword(actor.userId, newHash, false);
      await this.d.users.revokeSessions(actor.userId, { except: input.currentSessionId });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "user.password_changed",
        entityType: "user",
        entityId: actor.userId,
      });
    });
    await this.d.limiter.reset(key);
  }
}
