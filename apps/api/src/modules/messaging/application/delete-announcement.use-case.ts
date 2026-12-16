import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { MessagingDeps } from "./messaging.deps";

/** El autor borra su aviso; el administrador puede borrar los institucionales. Ajeno → 404. */
export class DeleteAnnouncementUseCase {
  constructor(private readonly d: MessagingDeps) {}

  async execute(actor: Actor, id: string) {
    await this.d.uow.run(async () => {
      const a = await this.d.messaging.findAnnouncement(actor.institutionId, id);
      const allowed = a && (a.authorId === actor.userId || (a.courseId === null && actor.role === "institution_admin"));
      if (!a || !allowed) throw new NotFoundError("Aviso no encontrado.");
      await this.d.messaging.deleteAnnouncement(actor.institutionId, id);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "announcement.deleted",
        entityType: "announcement",
        entityId: id,
        details: { title: a.title },
      });
    });
  }
}
