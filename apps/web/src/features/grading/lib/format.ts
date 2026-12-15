import type { Category, QualitativeLevel } from "@zynex/contracts";
import { useInstitution } from "@/features/institution/api/institution-api";

/**
 * Redondeo solo para mostrar (ADR 0003): mitad hacia arriba con los decimales de la escuela. `toPrecision(12)` corrige
 * representaciones binarias como 7.85 → 7.8499999 antes de redondear.
 */
export function roundForDisplay(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(Number((value * factor).toPrecision(12))) / factor;
}

/** Nota para mostrar; `null` siempre es «—» (un faltante nunca es cero). */
export function formatGrade(value: number | null | undefined, decimals: number): string {
  if (value === null || value === undefined) return "—";
  return roundForDisplay(value, decimals).toLocaleString("es-MX", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Puntos de una actividad (hasta 3 decimales, sin ceros sobrantes). */
export function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return roundForDisplay(value, 3).toLocaleString("es-MX", { maximumFractionDigits: 3 });
}

/** Formato de notas según la configuración de la escuela (escala y decimales). */
export function useGradeFormat() {
  const institution = useInstitution().data;
  const decimals = institution?.decimals ?? 1;
  const scale = institution?.gradeScale;
  const passingGrade = institution?.passingGrade ?? null;
  return {
    scale,
    passingGrade,
    decimals,
    format: (value: number | null | undefined) => formatGrade(value, decimals),
    /** «8.5 / 10» (sin escala cargada, solo el valor). */
    withScale: (value: number | null | undefined) =>
      value === null || value === undefined ? "—" : `${formatGrade(value, decimals)}${scale ? ` / ${scale}` : ""}`,
    /** Comparación con el mínimo aprobatorio de la escuela (misma regla que la beta: valor sin redondear). */
    isFailing: (value: number | null | undefined) =>
      value !== null && value !== undefined && passingGrade !== null && value < passingGrade,
  };
}

export const CATEGORY_LABELS: Record<Category, string> = {
  homework: "Tareas",
  exams: "Exámenes",
  projects: "Proyectos",
  participation: "Participación",
};
export const CATEGORY_ORDER: Category[] = ["homework", "exams", "projects", "participation"];

/**
 * Niveles cualitativos fijos (MEMORY Fase 3). El valor en base 10 solo sirve para mostrar su equivalente en la escala
 * de la escuela; la nota real la calcula el servidor.
 */
export const QUALITATIVE_LEVELS: { value: QualitativeLevel; label: string; base10: number }[] = [
  { value: "excellent", label: "Excelente", base10: 10 },
  { value: "good", label: "Bueno", base10: 8.5 },
  { value: "sufficient", label: "Suficiente", base10: 7 },
  { value: "insufficient", label: "Insuficiente", base10: 5 },
];
export const QUALITATIVE_LABELS = Object.fromEntries(QUALITATIVE_LEVELS.map((l) => [l.value, l.label])) as Record<
  QualitativeLevel,
  string
>;

/** Promedio de valores existentes (para la fila «Promedio del grupo»); sin valores → `null`. */
export function meanOf(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((s, v) => s + v, 0) / present.length : null;
}

/** Valor del selector de periodo para «Todo el ciclo». */
export const WHOLE_CYCLE = "all";
