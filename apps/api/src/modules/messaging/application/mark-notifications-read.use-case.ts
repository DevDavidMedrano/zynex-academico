import type { Actor } from "../../../shared/kernel/actor";
import type { MessagingDeps } from "./messaging.deps";

/** Marca como leídas las indicadas (o todas). Solo las propias. */
export class MarkNotificationsReadUseCase {
  constructor(private readonly d: Pick<MessagingDeps, "notifications" | "clock">) {}

  async execute(actor: Actor, ids?: readonly string[]) {
    await this.d.notifications.markRead(actor.institutionId, actor.userId, ids ?? null, this.d.clock.now());
  }
}
