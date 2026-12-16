import type { Actor } from "../../../shared/kernel/actor";
import type { MessagingDeps } from "./messaging.deps";

/** Avisos visibles: institucionales + los de mis clases (alumno: inscritas; docente: las que imparte). */
export class ListAnnouncementsUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor) {
    const filter =
      actor.role === "student"
        ? { studentId: actor.userId }
        : actor.role === "teacher"
          ? { teacherId: actor.userId }
          : null;
    const courses = filter ? await this.d.collab.courses(actor.institutionId, filter) : [];
    const byId = new Map(courses.map((c) => [c.id, c]));
    const list = await this.d.messaging.listAnnouncements(actor.institutionId, {
      courseIds: [...byId.keys()],
      includeInstitutional: true,
    });
    const names = await this.d.collab.names(actor.institutionId, [...new Set(list.map((a) => a.authorId))]);
    return list.map((a) => {
      const c = a.courseId ? byId.get(a.courseId) : null;
      return {
        id: a.id,
        course: c ? { id: c.id, subject: c.subject, group: c.group } : null,
        author: { fullName: a.courseId ? (names.get(a.authorId)?.fullName ?? "") : "Dirección" },
        title: a.title,
        body: a.body,
        createdAt: a.createdAt.toISOString(),
        canDelete: a.authorId === actor.userId || (a.courseId === null && actor.role === "institution_admin"),
      };
    });
  }
}
