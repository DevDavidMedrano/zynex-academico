import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { isStaleGrade, normalizedGrade } from "../domain/grade";
import type { GradingDeps } from "./grading.deps";

/**
 * Notas vistas desde entregas (estado del alumno, tabla del docente y detalle), con el valor en la escala de la escuela
 * y dos marcas calculadas aquí una sola vez: `stale` (hay una versión posterior a la calificada) y `exempt`.
 */
export class GetGradeViewsUseCase {
  constructor(private readonly d: Pick<GradingDeps, "grades" | "submissions" | "settings">) {}

  async execute(actor: Actor, maxByAssignment: ReadonlyMap<string, number>, studentId?: string) {
    const assignmentIds = [...maxByAssignment.keys()];
    const [{ gradeScale }, list, subs] = await Promise.all([
      this.d.settings.get(actor),
      this.d.grades.list(actor.institutionId, { assignmentIds, studentId }),
      this.d.submissions.list(actor.institutionId, { assignmentIds, studentId }),
    ]);
    const subOf = new Map(subs.map((s) => [`${s.assignmentId}|${s.studentId}`, s]));
    return list
      .filter((g) => !g.pending)
      .map((g) => {
        const s = subOf.get(`${g.assignmentId}|${g.studentId}`);
        return {
          assignmentId: g.assignmentId,
          studentId: g.studentId,
          gradeId: g.id,
          value: normalizedGrade(g, maxByAssignment.get(g.assignmentId) ?? 0, gradeScale),
          published: g.published,
          gradedVersion: g.gradedVersion,
          stale: isStaleGrade(g.gradedVersion, s?.versions.length || null),
          exempt: s?.status === "exempt",
          qualitativeLevel: g.qualitativeLevel,
          penaltyPct: g.penaltyPct,
          feedback: g.feedback,
          rubricScores: g.rubricScores
            ? Object.fromEntries(Object.entries(g.rubricScores).map(([k, v]) => [k, v === null ? null : fromMilli(v)]))
            : null,
          needsReview: g.needsReview,
        };
      });
  }
}
