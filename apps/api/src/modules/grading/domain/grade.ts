import type { Milli } from "../../../shared/kernel/decimal";
import { InvalidGradeError } from "./grading.errors";
import type { RubricScores } from "./rubric";

export type QualitativeLevel = "excellent" | "good" | "sufficient" | "insufficient";

/** Niveles cualitativos fijos en base 10 (beta app.js:157); se escalan a los puntos de la actividad. */
export const QUALITATIVE_LEVELS: Record<QualitativeLevel, number> = {
  excellent: 10,
  good: 8.5,
  sufficient: 7,
  insufficient: 5,
};

/** Puntos de un nivel cualitativo: nivel/10 × puntos máximos (Bueno con 10 puntos → 8.5; con 100 → 85). */
export const qualitativePointsMilli = (level: QualitativeLevel, maxMilli: Milli): Milli =>
  Math.round((QUALITATIVE_LEVELS[level] / 10) * maxMilli);

/**
 * Nota de un alumno en una actividad. Se guardan los puntos de la actividad (ADR 0003) y, congelados al calificar,
 * si la versión calificada fue tardía y el % de penalización vigente en ese momento (decisión del usuario).
 */
export interface Grade {
  id: string;
  institutionId: string;
  assignmentId: string;
  studentId: string;
  pointsMilli: Milli;
  rubricScores: RubricScores | null;
  qualitativeLevel: QualitativeLevel | null;
  feedback: string;
  privateNote: string;
  published: boolean;
  /** Número de versión calificada (null = registro manual sin entrega). */
  gradedVersion: number | null;
  late: boolean;
  penaltyPct: number;
  /** La rúbrica cambió (criterio nuevo) y la nota debe revisarse antes de publicarse otra vez. */
  needsReview: boolean;
  /** Examen con preguntas por revisar: no cuenta, no se publica en lote y el alumno no la ve hasta revisarse. */
  pending: boolean;
  gradedBy: string;
  gradedAt: Date;
}

export function assertPointsInRange(pointsMilli: Milli, maxMilli: Milli): void {
  if (!(maxMilli > 0)) throw new InvalidGradeError("La actividad no tiene puntaje máximo.");
  if (pointsMilli < 0 || pointsMilli > maxMilli) {
    throw new InvalidGradeError(`Los puntos deben estar entre 0 y ${maxMilli / 1000}.`);
  }
}

/**
 * Penalización que se congela al calificar: solo si la actividad penaliza y la versión calificada fue tardía.
 * Una versión de corrección (nunca tardía) no hereda la penalización de una entrega anterior.
 */
export function frozenPenalty(
  latePolicy: "allow" | "block" | "penalize",
  latePenaltyPct: number,
  gradedVersionLate: boolean,
): { late: boolean; penaltyPct: number } {
  const applies = latePolicy === "penalize" && gradedVersionLate;
  return { late: gradedVersionLate, penaltyPct: applies ? latePenaltyPct : 0 };
}

/**
 * Nota en la escala de la institución, sin redondear (ADR 0003): puntos/máximo × escala × (1 − penalización), mínimo 0.
 * Caso de la beta: 9/10 tardía con 10 % → 8.1 (escala 10) u 81 (escala 100).
 */
export function normalizedGrade(g: Pick<Grade, "pointsMilli" | "penaltyPct">, maxMilli: Milli, scale: number): number {
  if (!(maxMilli > 0)) return 0;
  return Math.max(0, (g.pointsMilli / maxMilli) * scale * (1 - g.penaltyPct / 100));
}

/**
 * La nota quedó atrás: hay una versión posterior a la calificada (o una versión después de un registro manual sin
 * entrega). Sigue contando (decisión del usuario) pero debe recalificarse y no se publica en lote.
 */
export function isStaleGrade(gradedVersion: number | null, latestVersion: number | null): boolean {
  if (latestVersion === null) return false;
  return gradedVersion === null || latestVersion > gradedVersion;
}

export type InboxBucket = "to_grade" | "draft" | "revision" | "graded";

/** Bandeja «Evaluaciones» (beta app.js:1035-1063): en qué pestaña cae una entrega enviada. */
export function inboxBucket(
  submissionStatus: string,
  grade: { published: boolean; gradedVersion: number | null } | null,
  latestVersion: number,
): InboxBucket {
  if (submissionStatus === "revision_requested") return "revision";
  if (!grade || isStaleGrade(grade.gradedVersion, latestVersion)) return "to_grade";
  return grade.published ? "graded" : "draft";
}
