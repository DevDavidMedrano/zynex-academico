import { ValidationError } from "../../../shared/kernel/domain-error";

/** Escala institucional: la escuela califica de 0 a 10 o de 0 a 100 (AGENTS.md §16). */
export type GradeScale = 10 | 100;

const roundTo2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Convierte los puntos obtenidos en una actividad (0..maxPoints) a la escala de la institución.
 * Ejemplo de la beta: una rúbrica de 100 puntos con 90 obtenidos vale 9 en escala 10 y 90 en escala 100.
 */
export function normalizeScore(points: number, maxPoints: number, scale: GradeScale): number {
  if (!(maxPoints > 0)) throw new ValidationError("El puntaje máximo debe ser mayor a 0.");
  if (!(points >= 0 && points <= maxPoints)) {
    throw new ValidationError(`Los puntos deben estar entre 0 y ${maxPoints}.`, { points, maxPoints });
  }
  return roundTo2((points / maxPoints) * scale);
}

/**
 * Cambia un valor de una escala a otra sin perder precisión (9.5 / 10 ↔ 95 / 100).
 * Se usa al cambiar la escala de la institución: mínimo aprobatorio, umbrales y notas de actividades numéricas.
 */
export function convertScale(value: number, from: GradeScale, to: GradeScale): number {
  if (!(value >= 0 && value <= from)) {
    throw new ValidationError(`El valor debe estar entre 0 y ${from}.`, { value, from });
  }
  return roundTo2((value * to) / from);
}
