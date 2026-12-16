import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { statusAfterGrading } from "../../submissions";
import { isStaleGrade } from "../domain/grade";
import { type GradingDeps, notifyPublished } from "./grading.deps";

/**
 * Publicación en lote (beta publicarLote): solo notas en borrador de actividades del docente. Las que necesitan revisión
 * por un cambio de rúbrica se omiten. La entrega pasa a «calificada».
 */
export class PublishGradesUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, gradeIds: readonly string[]): Promise<{ published: number }> {
    assertRole(actor, "teacher");
    return this.d.uow.run(async () => {
      const grades = await this.d.grades.findByIds(actor.institutionId, gradeIds);
      if (grades.length !== new Set(gradeIds).size) throw new NotFoundError("Alguna calificación no existe.");
      const assignmentIds = [...new Set(grades.map((g) => g.assignmentId))];
      const titles = new Map<string, string>();
      for (const id of assignmentIds) titles.set(id, (await this.d.assignments.forTeacher(actor, id)).assignment.title);
      const subs = await this.d.submissions.list(actor.institutionId, { assignmentIds });
      const subOf = new Map(subs.map((s) => [`${s.assignmentId}|${s.studentId}`, s]));
      // Solo borradores vigentes: ni los que requieren revisión por cambio de rúbrica, ni los de un exento, ni los
      // que quedaron atrás por una versión más reciente.
      const toPublish = grades.filter((g) => {
        const s = subOf.get(`${g.assignmentId}|${g.studentId}`);
        return (
          !g.published &&
          !g.needsReview &&
          !g.pending &&
          s?.status !== "exempt" &&
          !isStaleGrade(g.gradedVersion, s?.versions.length || null)
        );
      });
      if (toPublish.length === 0) return { published: 0 };
      await this.d.grades.setPublished(
        actor.institutionId,
        toPublish.map((g) => g.id),
        this.d.clock.now(),
      );
      for (const g of toPublish) {
        await notifyPublished(this.d, actor.institutionId, [g.studentId], titles.get(g.assignmentId) ?? "");
        const s = subOf.get(`${g.assignmentId}|${g.studentId}`) ?? null;
        const next = statusAfterGrading(s, true);
        if (s && next) await this.d.submissions.setStatus(actor.institutionId, s.id, next);
      }
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "grade.published_batch",
        entityType: "grade",
        details: { grades: toPublish.map((g) => ({ id: g.id, studentId: g.studentId, points: g.pointsMilli / 1000 })) },
      });
      return { published: toPublish.length };
    });
  }
}
