import { type Actor, assertRole } from "../../../shared/kernel/actor";
import type { CatalogKind } from "../domain/course";
import type { CatalogRepository } from "./ports/academic.repository.port";

/** Grupos o materias de la escuela (administración). */
export class ListCatalogUseCase {
  constructor(private readonly catalog: CatalogRepository) {}

  async execute(actor: Actor, kind: CatalogKind) {
    assertRole(actor, "institution_admin");
    const items = await this.catalog.list(kind, actor.institutionId);
    return items.map(({ id, name, coursesCount }) => ({ id, name, coursesCount }));
  }
}
