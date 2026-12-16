import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { Notifier } from "../../../shared/kernel/notifier";
import type { RateLimiter } from "../../../shared/kernel/rate-limiter";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { MessagingCollaborators, MessagingRepository, NotificationRepository } from "./ports/messaging.port";

export interface MessagingDeps {
  messaging: MessagingRepository;
  notifications: NotificationRepository;
  notifier: Notifier;
  collab: MessagingCollaborators;
  rateLimiter: RateLimiter;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
}

export const threadKey = (courseId: string, studentId: string) => `${courseId}|${studentId}`;
