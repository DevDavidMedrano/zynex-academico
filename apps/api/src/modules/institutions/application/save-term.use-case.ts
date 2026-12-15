import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { TermNameTakenError } from "../domain/institutions.errors";
import { assertValidTermDates, type Term } from "../domain/term";
import type { InstitutionsDeps } from "./institutions.deps";

export interface TermInput {
  name: string;
  startsOn: string | null;
  endsOn: string | null;
}

/** Crea un periodo (sin `termId`) o edita uno existente. */
export class SaveTermUseCase {
  constructor(private readonly d: InstitutionsDeps) {}

  async execute(actor: Actor, input: TermInput, termId?: string): Promise<Term> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const terms = await this.d.repo.listTerms(actor.institutionId);
      const existing = termId ? terms.find((t) => t.id === termId) : undefined;
      if (termId && !existing) throw new NotFoundError("Periodo no encontrado.");
      const name = input.name.trim();
      if (terms.some((t) => t.id !== termId && t.name.toLowerCase() === name.toLowerCase())) {
        throw new TermNameTakenError(`Ya existe un periodo llamado «${name}».`);
      }
      const term: Term = existing
        ? { ...existing, name, startsOn: input.startsOn, endsOn: input.endsOn }
        : {
            id: this.d.ids.next(),
            institutionId: actor.institutionId,
            name,
            position: Math.max(0, ...terms.map((t) => t.position)) + 1,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
          };
      assertValidTermDates(term, terms);
      if (existing) await this.d.repo.updateTerm(term);
      else await this.d.repo.insertTerm(term);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: existing ? "term.updated" : "term.created",
        entityType: "term",
        entityId: term.id,
        details: { ...input },
      });
      return term;
    });
  }
}
