import { and, asc, count, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { announcements, messages, notifications, threadReads } from "../../../infrastructure/db/schema";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { NotificationInput, Notifier } from "../../../shared/kernel/notifier";
import type {
  AnnouncementRecord,
  MessageRecord,
  MessagingRepository,
  NotificationRepository,
} from "../application/ports/messaging.port";

export class DrizzleMessagingRepository implements MessagingRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async listAnnouncements(
    institutionId: string,
    filter: { courseIds: readonly string[]; includeInstitutional: boolean },
  ) {
    const scope: SQL[] = [];
    if (filter.courseIds.length) scope.push(inArray(announcements.courseId, [...filter.courseIds]));
    if (filter.includeInstitutional) scope.push(isNull(announcements.courseId));
    if (scope.length === 0) return [];
    return this.db
      .select()
      .from(announcements)
      .where(and(eq(announcements.institutionId, institutionId), or(...scope)))
      .orderBy(desc(announcements.createdAt))
      .limit(200);
  }

  async findAnnouncement(institutionId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(announcements)
      .where(and(eq(announcements.institutionId, institutionId), eq(announcements.id, id)));
    return row ?? null;
  }

  async insertAnnouncement(a: AnnouncementRecord) {
    await this.db.insert(announcements).values(a);
  }

  async deleteAnnouncement(institutionId: string, id: string) {
    await this.db
      .delete(announcements)
      .where(and(eq(announcements.institutionId, institutionId), eq(announcements.id, id)));
  }

  async listMessages(
    institutionId: string,
    filter: { courses: readonly { id: string; teacherId: string }[]; studentId?: string },
  ): Promise<MessageRecord[]> {
    if (filter.courses.length === 0) return [];
    const perCourse = filter.courses.map((c) => and(eq(messages.courseId, c.id), eq(messages.teacherId, c.teacherId)));
    const conditions: SQL[] = [eq(messages.institutionId, institutionId), or(...perCourse) as SQL];
    if (filter.studentId) conditions.push(eq(messages.studentId, filter.studentId));
    const rows = await this.db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(asc(messages.createdAt));
    return rows.map((m) => ({ ...m, teacherId: m.teacherId ?? "" }));
  }

  async insertMessage(m: MessageRecord) {
    await this.db.insert(messages).values(m);
  }

  async lastReads(institutionId: string, userId: string) {
    const rows = await this.db
      .select()
      .from(threadReads)
      .where(and(eq(threadReads.institutionId, institutionId), eq(threadReads.userId, userId)));
    return new Map(rows.map((r) => [`${r.courseId}|${r.studentId}`, r.lastReadAt]));
  }

  async markThreadRead(institutionId: string, courseId: string, studentId: string, userId: string, at: Date) {
    await this.db
      .insert(threadReads)
      .values({ institutionId, courseId, studentId, userId, lastReadAt: at })
      .onConflictDoUpdate({
        target: [threadReads.courseId, threadReads.studentId, threadReads.userId],
        set: { lastReadAt: at },
      });
  }
}

export class DrizzleNotificationRepository implements NotificationRepository {
  constructor(private readonly ctx: DbContext) {}

  async list(institutionId: string, userId: string, limit: number) {
    const mine = and(eq(notifications.institutionId, institutionId), eq(notifications.userId, userId));
    const [items, [unread]] = await Promise.all([
      this.ctx
        .executor()
        .select({
          id: notifications.id,
          text: notifications.text,
          link: notifications.link,
          createdAt: notifications.createdAt,
          readAt: notifications.readAt,
        })
        .from(notifications)
        .where(mine)
        .orderBy(desc(notifications.createdAt))
        .limit(limit),
      this.ctx
        .executor()
        .select({ n: count() })
        .from(notifications)
        .where(and(mine, isNull(notifications.readAt))),
    ]);
    return { items, unread: unread?.n ?? 0 };
  }

  async markReadByLink(institutionId: string, userId: string, link: string, at: Date) {
    await this.ctx
      .executor()
      .update(notifications)
      .set({ readAt: at })
      .where(
        and(
          eq(notifications.institutionId, institutionId),
          eq(notifications.userId, userId),
          eq(notifications.link, link),
          isNull(notifications.readAt),
        ),
      );
  }

  async markRead(institutionId: string, userId: string, ids: readonly string[] | null, at: Date) {
    const conditions: SQL[] = [
      eq(notifications.institutionId, institutionId),
      eq(notifications.userId, userId),
      isNull(notifications.readAt),
    ];
    if (ids) {
      if (ids.length === 0) return;
      conditions.push(inArray(notifications.id, [...ids]));
    }
    await this.ctx
      .executor()
      .update(notifications)
      .set({ readAt: at })
      .where(and(...conditions));
  }
}

/** Notificaciones dentro de la transacción en curso; con `dedupeKey` no se repiten (ON CONFLICT DO NOTHING). */
export class DrizzleNotifier implements Notifier {
  constructor(
    private readonly ctx: DbContext,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async notify(institutionId: string, n: NotificationInput): Promise<void> {
    const userIds = [...new Set(n.userIds)];
    if (userIds.length === 0) return;
    const createdAt = this.clock.now();
    await this.ctx
      .executor()
      .insert(notifications)
      .values(
        userIds.map((userId) => ({
          id: this.ids.next(),
          institutionId,
          userId,
          text: n.text.slice(0, 300),
          // Defensa en profundidad: solo rutas internas de la web.
          link: n.link?.startsWith("/") && !n.link.startsWith("//") ? n.link : null,
          dedupeKey: n.dedupeKey ?? null,
          createdAt,
        })),
      )
      .onConflictDoNothing({ target: [notifications.userId, notifications.dedupeKey] });
  }
}
