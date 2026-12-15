import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { UsernameTakenError } from "../domain/identity.errors";
import { internalEmailFor, normalizeUsername, type UserAccount } from "../domain/user-account";
import { toUserDto, type UserDto } from "./to-dto";
import type { AssignableRole, Credential, UserAdminDeps } from "./user-admin.types";

export interface CreateUserInput {
  username: string;
  fullName: string;
  role: AssignableRole;
}

/** Alta de un usuario con contraseña temporal; debe cambiarla en su primer ingreso. */
export class CreateUserUseCase {
  constructor(private readonly d: UserAdminDeps) {}

  async execute(actor: Actor, input: CreateUserInput): Promise<{ user: UserDto; credential: Credential }> {
    assertRole(actor, "institution_admin");
    // Reentrante: dentro de la importación se suma a su transacción.
    return this.d.uow.run(async () => {
      const username = normalizeUsername(input.username);
      if (await this.d.users.usernameExists(username)) {
        throw new UsernameTakenError(`La matrícula «${input.username.trim()}» no está disponible.`, { username });
      }
      const temporaryPassword = this.d.tempPasswords.generate();
      const account: UserAccount = {
        id: this.d.ids.next(),
        institutionId: actor.institutionId,
        username,
        displayUsername: input.username.trim(),
        fullName: input.fullName.trim(),
        role: input.role,
        active: true,
        mustChangePassword: true,
        createdAt: this.d.clock.now(),
      };
      const passwordHash = await this.d.hasher.hash(temporaryPassword);
      await this.d.users.create(account, internalEmailFor(username, actor.institutionId), passwordHash);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "user.created",
        entityType: "user",
        entityId: account.id,
        details: { username: account.displayUsername, role: account.role },
      });
      return {
        user: toUserDto(account),
        credential: { username: account.displayUsername, fullName: account.fullName, temporaryPassword },
      };
    });
  }
}
