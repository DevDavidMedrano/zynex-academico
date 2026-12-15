import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { assertValidWeighting, type Weighting } from "../domain/final-grade";
import type { GradingDeps } from "./grading.deps";

/** Ponderación de la clase para todo el ciclo (la edita su docente; debe sumar 100). */
export class UpdateWeightingUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, courseId: string, weighting: Weighting): Promise<Weighting> {
    assertValidWeighting(weighting);
    return this.d.uow.run(async () => {
      const [course] = await this.d.courses.courses(actor.institutionId, { courseIds: [courseId] });
      if (!course || actor.role !== "teacher" || course.teacherId !== actor.userId) {
        throw new NotFoundError("Clase no encontrada.");
      }
      const before = await this.d.weightings.get(actor.institutionId, courseId);
      await this.d.weightings.save(actor.institutionId, courseId, weighting, actor.userId);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "weighting.updated",
        entityType: "course",
        entityId: courseId,
        details: { before, after: weighting },
      });
      return weighting;
    });
  }
}
