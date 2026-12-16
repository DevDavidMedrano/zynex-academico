import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { RateLimiter } from "../../shared/kernel/rate-limiter";
import { DeleteAnnouncementUseCase } from "./application/delete-announcement.use-case";
import { GetThreadUseCase } from "./application/get-thread.use-case";
import { ListAnnouncementsUseCase } from "./application/list-announcements.use-case";
import { ListNotificationsUseCase } from "./application/list-notifications.use-case";
import { ListThreadsUseCase } from "./application/list-threads.use-case";
import { MarkNotificationsReadUseCase } from "./application/mark-notifications-read.use-case";
import type { MessagingCollaborators } from "./application/ports/messaging.port";
import { PublishAnnouncementUseCase } from "./application/publish-announcement.use-case";
import { SendMessageUseCase } from "./application/send-message.use-case";
import {
  DrizzleMessagingRepository,
  DrizzleNotificationRepository,
  DrizzleNotifier,
} from "./infrastructure/drizzle-messaging.repositories";
import { createMessagingRoutes } from "./presentation/messaging.routes";

export interface MessagingModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  rateLimiter: RateLimiter;
  collab: MessagingCollaborators;
}

/** Avisos, mensajes docente ↔ alumno y notificaciones. Expone el `Notifier` que usan los demás módulos. */
export function createMessagingModule(m: MessagingModuleDeps) {
  const notifier = new DrizzleNotifier(m.dbContext, m.ids, m.clock);
  const deps = {
    messaging: new DrizzleMessagingRepository(m.dbContext),
    notifications: new DrizzleNotificationRepository(m.dbContext),
    notifier,
    collab: m.collab,
    rateLimiter: m.rateLimiter,
    uow: m.dbContext.uow,
    audit: m.audit,
    clock: m.clock,
    ids: m.ids,
  };
  const router = createMessagingRoutes({
    guards: m.guards,
    listAnnouncements: new ListAnnouncementsUseCase(deps),
    publish: new PublishAnnouncementUseCase(deps),
    remove: new DeleteAnnouncementUseCase(deps),
    threads: new ListThreadsUseCase(deps),
    thread: new GetThreadUseCase(deps),
    send: new SendMessageUseCase(deps),
    notifications: new ListNotificationsUseCase(deps),
    markRead: new MarkNotificationsReadUseCase(deps),
  });
  return { router, notifier };
}
