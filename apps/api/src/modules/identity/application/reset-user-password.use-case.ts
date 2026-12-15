import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { Credential, UserAdminDeps } from "./user-admin.types";

/** El administrador genera una contraseña temporal; se cierran las sesiones del usuario y debe cambiarla al entrar. */
export class ResetUserPasswordUseCase {
  constructor(private readonly d: UserAdminDeps) {}

  async execute(actor: Actor, userId: string): Promise<Credential> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const user = await this.d.users.findById(actor.institutionId, userId);
      if (!user || user.role === "platform_admin") throw new NotFoundError("Usuario no encontrado.");
      const temporaryPassword = this.d.tempPasswords.generate();
      await this.d.users.setPassword(user.id, await this.d.hasher.hash(temporaryPassword), true);
      await this.d.users.revokeSessions(user.id);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "user.password_reset",
        entityType: "user",
        entityId: user.id,
      });
      return { username: user.displayUsername, fullName: user.fullName, temporaryPassword };
    });
  }
}
