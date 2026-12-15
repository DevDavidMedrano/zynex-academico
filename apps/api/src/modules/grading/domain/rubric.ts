import type { Milli } from "../../../shared/kernel/decimal";
import { InvalidGradeError } from "./grading.errors";

/** Criterio de rúbrica (beta: criterio, descripción y máximo; sin niveles). */
export interface RubricCriterion {
  id: string;
  name: string;
  description: string;
  maxMilli: Milli;
}

/** Puntos por criterio; `null` = sin calificar (criterio agregado después de calificar). */
export type RubricScores = Record<string, Milli | null>;

/** Puntaje máximo de la actividad con rúbrica = suma de los máximos de sus criterios (AGENTS §16). */
export const rubricMaxMilli = (criteria: readonly RubricCriterion[]): Milli =>
  criteria.reduce((sum, c) => sum + c.maxMilli, 0);

export function assertValidRubric(criteria: readonly RubricCriterion[]): void {
  if (criteria.length === 0) throw new InvalidGradeError("La rúbrica necesita al menos un criterio.");
  if (criteria.length > 20) throw new InvalidGradeError("La rúbrica admite como máximo 20 criterios.");
  for (const c of criteria) {
    if (!c.name.trim()) throw new InvalidGradeError("Todos los criterios necesitan nombre.");
    if (c.maxMilli <= 0) throw new InvalidGradeError(`El máximo de «${c.name}» debe ser mayor que 0.`);
  }
}

/**
 * Calificación con rúbrica: todos los criterios son obligatorios y cada uno se recorta a [0, máximo] (beta
 * app.js:1116-1117). Devuelve los puntos por criterio y el total.
 */
export function scoreRubric(
  criteria: readonly RubricCriterion[],
  input: Record<string, Milli | null | undefined>,
): { scores: RubricScores; totalMilli: Milli } {
  const scores: RubricScores = {};
  let total = 0;
  for (const c of criteria) {
    const raw = input[c.id];
    if (raw === null || raw === undefined) throw new InvalidGradeError(`Falta el puntaje de «${c.name}».`);
    const clamped = Math.min(Math.max(raw, 0), c.maxMilli);
    scores[c.id] = clamped;
    total += clamped;
  }
  return { scores, totalMilli: total };
}

/**
 * Al editar una rúbrica con notas (beta recalcularPorRubrica): criterio conservado → se recorta al nuevo máximo;
 * eliminado → se descarta; nuevo → queda sin calificar y la nota vuelve a borrador para revisarla.
 */
export function rescoreForNewRubric(
  scores: RubricScores,
  criteria: readonly RubricCriterion[],
): { scores: RubricScores; totalMilli: Milli; needsReview: boolean } {
  const next: RubricScores = {};
  let total = 0;
  let needsReview = false;
  for (const c of criteria) {
    const prev = scores[c.id];
    if (prev === undefined || prev === null) {
      next[c.id] = null;
      needsReview = true;
    } else {
      const v = Math.min(prev, c.maxMilli);
      next[c.id] = v;
      total += v;
    }
  }
  return { scores: next, totalMilli: total, needsReview };
}
