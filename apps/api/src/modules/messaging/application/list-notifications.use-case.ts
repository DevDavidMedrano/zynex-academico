import type { Actor } from "../../../shared/kernel/actor";
import type { MessagingDeps } from "./messaging.deps";

/** Notificaciones del usuario (las más recientes) y cuántas no ha leído. */
export class ListNotificationsUseCase {
  constructor(private readonly d: Pick<MessagingDeps, "notifications">) {}

  async execute(actor: Actor, limit: number) {
    const { items, unread } = await this.d.notifications.list(actor.institutionId, actor.userId, limit);
    return {
      unread,
      items: items.map((n) => ({
        id: n.id,
        text: n.text,
        link: n.link,
        createdAt: n.createdAt.toISOString(),
        read: n.readAt !== null,
      })),
    };
  }
}
