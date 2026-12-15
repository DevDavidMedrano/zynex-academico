import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { SelfLockoutError } from "../domain/identity.errors";
import type { UserAccount } from "../domain/user-account";
import { toUserDto, type UserDto } from "./to-dto";
import type { AssignableRole, UserAdminDeps } from "./user-admin.types";

export interface UpdateUserInput {
  fullName?: string;
  role?: AssignableRole;
  active?: boolean;
}

/** Cambia nombre, rol o estado. Desactivar cierra las sesiones. Siempre debe quedar un administrador activo. */
export class UpdateUserUseCase {
  constructor(private readonly d: UserAdminDeps) {}

  async execute(actor: Actor, userId: string, changes: UpdateUserInput): Promise<UserDto> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const user = await this.d.users.findById(actor.institutionId, userId);
      if (!user || user.role === "platform_admin") throw new NotFoundError("Usuario no encontrado.");

      const losesAdmin =
        user.role === "institution_admin" &&
        user.active &&
        ((changes.role !== undefined && changes.role !== "institution_admin") || changes.active === false);
      if (losesAdmin && user.id === actor.userId) {
        throw new SelfLockoutError("No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.");
      }
      if (losesAdmin && (await this.d.users.countActiveAdmins(actor.institutionId)) <= 1) {
        throw new SelfLockoutError("Debe quedar al menos un administrador activo en la escuela.");
      }

      const updated: UserAccount = {
        ...user,
        fullName: changes.fullName?.trim() ?? user.fullName,
        role: changes.role ?? user.role,
        active: changes.active ?? user.active,
      };
      await this.d.users.update(updated);
      if (user.active && !updated.active) await this.d.users.revokeSessions(user.id);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "user.updated",
        entityType: "user",
        entityId: user.id,
        details: { changes },
      });
      return toUserDto(updated);
    });
  }
}
