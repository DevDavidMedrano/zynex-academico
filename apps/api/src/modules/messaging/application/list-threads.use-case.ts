import type { Actor } from "../../../shared/kernel/actor";
import { type MessagingDeps, threadKey } from "./messaging.deps";

/**
 * Conversaciones: el alumno ve una por cada clase inscrita (puede iniciarla); el docente, las que tienen mensajes en sus
 * clases (para iniciar una nueva elige alumno desde la clase).
 */
export class ListThreadsUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor) {
    const isStudent = actor.role === "student";
    const courses = await this.d.collab.courses(
      actor.institutionId,
      isStudent ? { studentId: actor.userId } : { teacherId: actor.userId },
    );
    const byId = new Map(courses.map((c) => [c.id, c]));
    const msgs = await this.d.messaging.listMessages(actor.institutionId, {
      courses,
      studentId: isStudent ? actor.userId : undefined,
    });
    // Solo alumnos inscritos actualmente (no se muestran datos de quien ya se dio de baja).
    const enrolled = new Set<string>();
    if (!isStudent) {
      for (const c of courses) {
        for (const s of await this.d.collab.enrolledStudentIds(actor.institutionId, c.id))
          enrolled.add(threadKey(c.id, s));
      }
    }
    const reads = await this.d.messaging.lastReads(actor.institutionId, actor.userId);
    const keys = new Set(
      msgs.map((m) => threadKey(m.courseId, m.studentId)).filter((k) => isStudent || enrolled.has(k)),
    );
    if (isStudent) for (const c of courses) keys.add(threadKey(c.id, actor.userId));
    const people = await this.d.collab.names(actor.institutionId, [
      ...new Set([...msgs.map((m) => m.studentId), ...courses.map((c) => c.teacherId), actor.userId]),
    ]);
    return [...keys]
      .map((key) => {
        const [courseId = "", studentId = ""] = key.split("|");
        const course = byId.get(courseId);
        if (!course) return null;
        const thread = msgs.filter((m) => m.courseId === courseId && m.studentId === studentId);
        const last = thread.at(-1) ?? null;
        const readAt = reads.get(key);
        return {
          course: { id: course.id, subject: course.subject, group: course.group },
          student: {
            id: studentId,
            fullName: people.get(studentId)?.fullName ?? "",
            username: people.get(studentId)?.username ?? "",
          },
          teacher: { fullName: people.get(course.teacherId)?.fullName ?? "" },
          lastMessage: last
            ? {
                body: last.body.slice(0, 160),
                createdAt: last.createdAt.toISOString(),
                fromMe: last.senderId === actor.userId,
              }
            : null,
          unread: thread.filter((m) => m.senderId !== actor.userId && (!readAt || m.createdAt > readAt)).length,
        };
      })
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .sort((a, b) => (b.lastMessage?.createdAt ?? "").localeCompare(a.lastMessage?.createdAt ?? ""));
  }
}
