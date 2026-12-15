import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import type { RubricCriterion } from "../domain/rubric";
import { rescoreForNewRubric } from "../domain/rubric";
import type { GradingDeps } from "./grading.deps";

/**
 * Recalcula las notas de una actividad tras editar su rúbrica (AGENTS §16). Lo invoca el módulo de actividades dentro de
 * su transacción. Criterio nuevo → la nota vuelve a borrador y se marca para revisar.
 */
export class RecalculateForRubricUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, assignmentId: string, criteria: readonly RubricCriterion[]): Promise<void> {
    const grades = await this.d.grades.list(actor.institutionId, { assignmentIds: [assignmentId] });
    for (const g of grades) {
      if (!g.rubricScores) continue;
      const r = rescoreForNewRubric(g.rubricScores, criteria);
      await this.d.grades.save({
        ...g,
        rubricScores: r.scores,
        pointsMilli: r.totalMilli,
        needsReview: r.needsReview,
        published: r.needsReview ? false : g.published,
      });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "grade.recalculated_by_rubric",
        entityType: "grade",
        entityId: g.id,
        details: {
          before: fromMilli(g.pointsMilli),
          after: fromMilli(r.totalMilli),
          backToDraft: r.needsReview && g.published,
        },
      });
    }
  }
}
