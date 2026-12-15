import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { fromMilli, toMilli } from "../../../shared/kernel/decimal";
import { assertValidRubric } from "../domain/rubric";
import type { GradingDeps } from "./grading.deps";

/** Guarda una rúbrica como plantilla de la escuela (beta app.js:1811-1817). */
export class SaveRubricTemplateUseCase {
  constructor(private readonly d: Pick<GradingDeps, "templates" | "ids" | "audit">) {}

  async execute(actor: Actor, input: { name: string; criteria: { name: string; description: string; max: number }[] }) {
    assertRole(actor, "teacher");
    const criteria = input.criteria.map((c) => ({
      name: c.name.trim(),
      description: c.description.trim(),
      maxMilli: toMilli(c.max),
    }));
    assertValidRubric(criteria.map((c, i) => ({ id: String(i), ...c })));
    const template = { id: this.d.ids.next(), name: input.name.trim(), criteria };
    await this.d.templates.insert(actor.institutionId, template, actor.userId);
    await this.d.audit.record({
      institutionId: actor.institutionId,
      actorId: actor.userId,
      action: "rubric_template.created",
      entityType: "rubric_template",
      entityId: template.id,
      details: { name: template.name },
    });
    return {
      id: template.id,
      name: template.name,
      criteria: criteria.map((c) => ({ name: c.name, description: c.description, max: fromMilli(c.maxMilli) })),
    };
  }
}
