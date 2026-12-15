import type { Actor } from "../../../shared/kernel/actor";
import type { Term } from "../domain/term";
import type { InstitutionRepository } from "./ports/institution.repository.port";

export class ListTermsUseCase {
  constructor(private readonly repo: InstitutionRepository) {}

  execute(actor: Actor): Promise<Term[]> {
    return this.repo.listTerms(actor.institutionId);
  }
}
