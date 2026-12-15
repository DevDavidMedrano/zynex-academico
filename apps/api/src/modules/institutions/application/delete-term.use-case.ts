import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { TermInUseError } from "../domain/institutions.errors";
import type { InstitutionsDeps } from "./institutions.deps";

/** Solo se borra un periodo que no sea el actual. (Cuando existan actividades por periodo, también se validará eso.) */
export class DeleteTermUseCase {
  constructor(private readonly d: InstitutionsDeps) {}

  async execute(actor: Actor, termId: string): Promise<void> {
    assertRole(actor, "institution_admin");
    await this.d.uow.run(async () => {
      const term = await this.d.repo.findTerm(actor.institutionId, termId);
      if (!term) throw new NotFoundError("Periodo no encontrado.");
      const settings = await this.d.repo.getSettings(actor.institutionId);
      if (settings?.currentTermId === termId) {
        throw new TermInUseError("No se puede borrar el periodo actual. Elige otro periodo actual primero.");
      }
      await this.d.repo.deleteTerm(actor.institutionId, termId);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "term.deleted",
        entityType: "term",
        entityId: termId,
        details: { name: term.name },
      });
    });
  }
}
