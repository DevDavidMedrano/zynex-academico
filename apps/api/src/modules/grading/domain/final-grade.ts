import { InvalidWeightingError } from "./grading.errors";

export const CATEGORIES = ["homework", "exams", "projects", "participation"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Weighting = Record<Category, number>;

/** Ponderación por defecto de la beta (datos.js:44). */
export const DEFAULT_WEIGHTING: Weighting = { homework: 30, exams: 40, projects: 20, participation: 10 };

/** Pesos enteros de 0 a 100 que suman exactamente 100 (la beta comparaba flotantes). */
export function assertValidWeighting(w: Weighting): void {
  const values = CATEGORIES.map((c) => w[c]);
  if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) {
    throw new InvalidWeightingError("Cada peso debe ser un entero entre 0 y 100.");
  }
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum !== 100) throw new InvalidWeightingError(`Los pesos deben sumar 100 (suman ${sum}).`);
}

export interface CategoryResult {
  category: Category;
  weight: number;
  /** Promedio simple de las notas de la categoría; null si no tiene notas. */
  average: number | null;
  /** Aporte al final ya redistribuido (los aportes suman el final). */
  contribution: number | null;
}

/**
 * Calificación final (AGENTS §16, beta finalMateria): promedio por categoría × peso; las categorías sin notas (o con peso 0)
 * no cuentan y su peso se redistribuye. Exento, sin calificar y no entregado llegan como null y no son cero.
 */
export function finalGrade(
  entries: readonly { category: Category; value: number | null }[],
  weights: Weighting,
): { final: number | null; categories: CategoryResult[] } {
  const averages = CATEGORIES.map((category) => {
    const values = entries.filter((e) => e.category === category && e.value !== null).map((e) => e.value as number);
    const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    return { category, weight: weights[category], average };
  });
  const counted = averages.filter((a) => a.average !== null && a.weight > 0);
  const totalWeight = counted.reduce((s, a) => s + a.weight, 0);
  const final =
    totalWeight > 0 ? counted.reduce((s, a) => s + (a.average as number) * a.weight, 0) / totalWeight : null;
  return {
    final,
    categories: averages.map((a) => ({
      ...a,
      contribution: a.average !== null && a.weight > 0 && totalWeight > 0 ? (a.average * a.weight) / totalWeight : null,
    })),
  };
}

/** Seguimiento por promedio: por debajo del umbral (estricto). Igual al mínimo aprueba (beta app.js:232). */
export const isAtRisk = (final: number | null, riskThreshold: number) => final !== null && final < riskThreshold;
export const isFailing = (value: number | null, passingGrade: number) => value !== null && value < passingGrade;
