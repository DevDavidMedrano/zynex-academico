import { fromMilli } from "../../../shared/kernel/decimal";
import { type Grade, normalizedGrade } from "../domain/grade";

export function toGradeDto(g: Grade, maxMilli: number, scale: number) {
  return {
    id: g.id,
    assignmentId: g.assignmentId,
    studentId: g.studentId,
    points: fromMilli(g.pointsMilli),
    maxPoints: fromMilli(maxMilli),
    value: normalizedGrade(g, maxMilli, scale),
    rubricScores: g.rubricScores
      ? Object.fromEntries(Object.entries(g.rubricScores).map(([k, v]) => [k, v === null ? null : fromMilli(v)]))
      : null,
    qualitativeLevel: g.qualitativeLevel,
    feedback: g.feedback,
    privateNote: g.privateNote,
    published: g.published,
    gradedVersion: g.gradedVersion,
    late: g.late,
    penaltyPct: g.penaltyPct,
    needsReview: g.needsReview,
    gradedAt: g.gradedAt.toISOString(),
  };
}
