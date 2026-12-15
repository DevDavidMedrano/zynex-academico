import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import type { GradingDeps } from "./grading.deps";

/** Plantillas de rúbrica de la escuela (compartidas entre docentes). */
export class ListRubricTemplatesUseCase {
  constructor(private readonly d: Pick<GradingDeps, "templates">) {}

  async execute(actor: Actor) {
    assertRole(actor, "teacher");
    const list = await this.d.templates.list(actor.institutionId);
    return list.map((t) => ({
      id: t.id,
      name: t.name,
      criteria: t.criteria.map((c) => ({ name: c.name, description: c.description, max: fromMilli(c.maxMilli) })),
    }));
  }
}
