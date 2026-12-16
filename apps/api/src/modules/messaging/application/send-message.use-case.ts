import type { Actor } from "../../../shared/kernel/actor";
import type { MessagingDeps } from "./messaging.deps";
import { threadFor } from "./thread-access";

/** Envía un mensaje en el hilo (clase, alumno) y notifica a la otra parte. */
export class SendMessageUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor, courseId: string, studentId: string, body: string) {
    await this.d.rateLimiter.consume(`message:${actor.userId}`, 30, 60);
    return this.d.uow.run(async () => {
      const course = await threadFor(this.d, actor, courseId, studentId);
      const now = this.d.clock.now();
      const id = this.d.ids.next();
      await this.d.messaging.insertMessage({
        id,
        institutionId: actor.institutionId,
        courseId,
        studentId,
        senderId: actor.userId,
        teacherId: course.teacherId,
        body: body.trim(),
        createdAt: now,
      });
      await this.d.messaging.markThreadRead(actor.institutionId, courseId, studentId, actor.userId, now);
      const names = await this.d.collab.names(actor.institutionId, [actor.userId]);
      const toTeacher = actor.role === "student";
      await this.d.notifier.notify(actor.institutionId, {
        userIds: [toTeacher ? course.teacherId : studentId],
        text: `Nuevo mensaje de ${names.get(actor.userId)?.fullName ?? ""} (${course.subject} · ${course.group}).`,
        link: `/mensajes/${courseId}/${studentId}`,
      });
      return { id };
    });
  }
}
