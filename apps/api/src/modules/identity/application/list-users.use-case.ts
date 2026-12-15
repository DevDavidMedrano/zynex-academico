import { type Actor, assertRole } from "../../../shared/kernel/actor";
import type { Page, UserAccountRepository, UserListFilter } from "./ports/user-account.repository.port";
import { toUserDto, type UserDto } from "./to-dto";

export class ListUsersUseCase {
  constructor(private readonly users: UserAccountRepository) {}

  async execute(
    actor: Actor,
    filter: UserListFilter,
    page: Page,
  ): Promise<{ items: UserDto[]; total: number; page: number; pageSize: number }> {
    assertRole(actor, "institution_admin");
    const { items, total } = await this.users.list(actor.institutionId, filter, page);
    return { items: items.map(toUserDto), total, ...page };
  }
}
