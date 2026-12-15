import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { InUseError } from "../domain/academic.errors";
import type { CatalogKind } from "../domain/course";
import { type AcademicDeps, KIND_LABEL } from "./academic.deps";

/** Solo se borra un grupo o una materia que no tenga clases. */
export class DeleteCatalogItemUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, kind: CatalogKind, id: string): Promise<void> {
    assertRole(actor, "institution_admin");
    await this.d.uow.run(async () => {
      const item = (await this.d.catalog.list(kind, actor.institutionId)).find((i) => i.id === id);
      if (!item) throw new NotFoundError(`No se encontró el ${KIND_LABEL[kind]}.`);
      if (item.coursesCount > 0) {
        throw new InUseError(`No se puede borrar: el ${KIND_LABEL[kind]} tiene ${item.coursesCount} clase(s).`);
      }
      await this.d.catalog.delete(kind, actor.institutionId, id);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: `${kind}.deleted`,
        entityType: kind,
        entityId: id,
        details: { name: item.name },
      });
    });
  }
}
