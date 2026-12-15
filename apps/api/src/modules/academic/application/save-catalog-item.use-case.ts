import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { NameTakenError } from "../domain/academic.errors";
import { type CatalogItem, type CatalogKind, sameName } from "../domain/course";
import { type AcademicDeps, KIND_LABEL } from "./academic.deps";

/** Crea (sin `id`) o renombra un grupo o una materia. Los nombres no se repiten en la escuela. */
export class SaveCatalogItemUseCase {
  constructor(private readonly d: AcademicDeps) {}

  async execute(actor: Actor, kind: CatalogKind, name: string, id?: string): Promise<CatalogItem> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const all = await this.d.catalog.list(kind, actor.institutionId);
      if (all.some((i) => i.id !== id && sameName(i.name, name))) {
        throw new NameTakenError(`Ya existe el ${KIND_LABEL[kind]} «${name.trim()}».`);
      }
      const existing = id ? all.find((i) => i.id === id) : undefined;
      if (id && !existing) throw new NotFoundError(`No se encontró el ${KIND_LABEL[kind]}.`);
      const item: CatalogItem = { id: id ?? this.d.ids.next(), institutionId: actor.institutionId, name: name.trim() };
      if (existing) await this.d.catalog.rename(kind, item);
      else await this.d.catalog.insert(kind, item);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: `${kind}.${existing ? "renamed" : "created"}`,
        entityType: kind,
        entityId: item.id,
        details: { name: item.name, ...(existing ? { previousName: existing.name } : {}) },
      });
      return item;
    });
  }
}
