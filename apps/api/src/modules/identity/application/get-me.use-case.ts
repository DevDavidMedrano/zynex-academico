import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { UserAccountRepository } from "./ports/user-account.repository.port";

export interface MeDto {
  id: string;
  username: string;
  fullName: string;
  role: Actor["role"];
  institutionId: string;
  mustChangePassword: boolean;
}

export class GetMeUseCase {
  constructor(private readonly users: UserAccountRepository) {}

  async execute(actor: Actor): Promise<MeDto> {
    const user = await this.users.findById(actor.institutionId, actor.userId);
    if (!user) throw new NotFoundError("Usuario no encontrado.");
    return {
      id: user.id,
      username: user.displayUsername,
      fullName: user.fullName,
      role: user.role,
      institutionId: user.institutionId,
      mustChangePassword: user.mustChangePassword,
    };
  }
}
