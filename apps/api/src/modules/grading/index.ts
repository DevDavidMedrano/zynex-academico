// API pública del módulo de calificaciones (lo único que otros módulos pueden importar).
export { CATEGORIES, type Category, DEFAULT_WEIGHTING, finalGrade, type Weighting } from "./domain/final-grade";
export { type Grade, isStaleGrade, normalizedGrade } from "./domain/grade";
export { convertScale, type GradeScale, normalizeScore } from "./domain/grade-scale";
export type { RubricCriterion } from "./domain/rubric";
