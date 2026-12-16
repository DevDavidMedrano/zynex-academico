import type { Actor } from "../../../shared/kernel/actor";
import { ForbiddenError, NotFoundError } from "../../../shared/kernel/domain-error";
import { canPublishAnnouncement } from "../domain/messaging";
import type { MessagingDeps } from "./messaging.deps";

/** Publica un aviso de clase (docente) o institucional (administrador) y notifica a sus destinatarios. */
export class PublishAnnouncementUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor, input: { courseId: string | null; title: string; body: string }) {
    await this.d.rateLimiter.consume(`announce:${actor.userId}`, 20, 60);
    // Un aviso institucional notifica a toda la escuela: límite mucho menor.
    if (input.courseId === null) await this.d.rateLimiter.consume(`announce-all:${actor.institutionId}`, 5, 3600);
    return this.d.uow.run(async () => {
      const course = input.courseId
        ? ((await this.d.collab.courses(actor.institutionId, { courseIds: [input.courseId] }))[0] ?? null)
        : null;
      if (input.courseId && !course) throw new NotFoundError("Clase no encontrada.");
      if (!canPublishAnnouncement(actor, course)) throw new ForbiddenError("No puedes publicar este aviso.");
      const id = this.d.ids.next();
      await this.d.messaging.insertAnnouncement({
        id,
        institutionId: actor.institutionId,
        courseId: input.courseId,
        authorId: actor.userId,
        title: input.title.trim(),
        body: input.body.trim(),
        createdAt: this.d.clock.now(),
      });
      const recipients = course
        ? await this.d.collab.enrolledStudentIds(actor.institutionId, course.id)
        : await this.d.collab.activeUserIds(actor, ["student", "teacher"]);
      await this.d.notifier.notify(actor.institutionId, {
        userIds: recipients.filter((u) => u !== actor.userId),
        text: `Nuevo aviso: ${input.title.trim()}`,
        link: "/avisos",
        dedupeKey: `announcement:${id}`,
      });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "announcement.published",
        entityType: "announcement",
        entityId: id,
        details: { courseId: input.courseId, title: input.title.trim() },
      });
      return { id };
    });
  }
}
