import type { Actor } from "../../../shared/kernel/actor";
import type { MessagingDeps } from "./messaging.deps";
import { threadFor } from "./thread-access";

/** Mensajes del hilo; al abrirlo queda leído para quien lo abre. */
export class GetThreadUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor, courseId: string, studentId: string) {
    const course = await threadFor(this.d, actor, courseId, studentId);
    const msgs = await this.d.messaging.listMessages(actor.institutionId, { courses: [course], studentId });
    const people = await this.d.collab.names(actor.institutionId, [studentId, course.teacherId]);
    const now = this.d.clock.now();
    await this.d.messaging.markThreadRead(actor.institutionId, courseId, studentId, actor.userId, now);
    // Las notificaciones de esta conversación también quedan leídas.
    await this.d.notifications.markReadByLink(
      actor.institutionId,
      actor.userId,
      `/mensajes/${courseId}/${studentId}`,
      now,
    );
    return {
      course: { id: course.id, subject: course.subject, group: course.group },
      student: {
        id: studentId,
        fullName: people.get(studentId)?.fullName ?? "",
        username: people.get(studentId)?.username ?? "",
      },
      teacher: { fullName: people.get(course.teacherId)?.fullName ?? "" },
      messages: msgs.map((m) => ({
        id: m.id,
        body: m.body,
        createdAt: m.createdAt.toISOString(),
        fromMe: m.senderId === actor.userId,
        senderName: people.get(m.senderId)?.fullName ?? "",
      })),
    };
  }
}
