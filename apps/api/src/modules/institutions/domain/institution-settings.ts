import { InvalidSettingsError } from "./institutions.errors";

export type GradeScale = 10 | 100;
export type EducationLevel = "primary" | "secondary" | "university";

export interface InstitutionSettings {
  id: string;
  name: string;
  educationLevel: EducationLevel;
  cycleName: string;
  currentTermId: string | null;
  gradeScale: GradeScale;
  /** En la escala actual. Igual al mínimo aprueba (regla de la beta). */
  passingGrade: number;
  /** Promedio por debajo del cual el alumno entra en seguimiento (escala actual). */
  riskThreshold: number;
  /** Porcentaje de asistencia (0–100); no depende de la escala. */
  attendanceThreshold: number;
  /** Decimales que se muestran (0–2). Solo presentación: los cálculos usan el valor completo. */
  decimals: number;
  maxFileMb: number;
  maxFilesPerSubmission: number;
  allowedFormats: string[];
  timezone: string;
}

export type SettingsChanges = Partial<Omit<InstitutionSettings, "id">>;

/** Precisión con la que se guardan los umbrales (numeric(6,3)). */
const THOUSANDTHS = 1000;
const round3 = (v: number) => Math.round(v * THOUSANDTHS) / THOUSANDTHS;

/**
 * Convierte un umbral entre escalas sin redondear a la precisión de pantalla: 6.5 ↔ 65 y 65.25 ↔ 6.525.
 * Así ir y volver entre 0–10 y 0–100 conserva el valor exacto (AGENTS.md §14.5.5).
 */
export function convertThreshold(value: number, from: GradeScale, to: GradeScale): number {
  return round3((value * to) / from);
}

/**
 * Aplica cambios de configuración. Si cambia la escala, el mínimo aprobatorio y el umbral de riesgo se convierten
 * (salvo que la misma petición traiga valores nuevos, que se interpretan ya en la escala nueva).
 */
export function applySettingsChanges(current: InstitutionSettings, changes: SettingsChanges): InstitutionSettings {
  const scale = changes.gradeScale ?? current.gradeScale;
  const scaleChanged = scale !== current.gradeScale;
  const next: InstitutionSettings = {
    ...current,
    ...changes,
    gradeScale: scale,
    passingGrade:
      changes.passingGrade ??
      (scaleChanged ? convertThreshold(current.passingGrade, current.gradeScale, scale) : current.passingGrade),
    riskThreshold:
      changes.riskThreshold ??
      (scaleChanged ? convertThreshold(current.riskThreshold, current.gradeScale, scale) : current.riskThreshold),
    allowedFormats: changes.allowedFormats ? [...new Set(changes.allowedFormats)] : current.allowedFormats,
  };

  if (next.passingGrade < 0 || next.passingGrade > scale) {
    throw new InvalidSettingsError(`El mínimo aprobatorio debe estar entre 0 y ${scale}.`);
  }
  if (next.riskThreshold < 0 || next.riskThreshold > scale) {
    throw new InvalidSettingsError(`El umbral de seguimiento debe estar entre 0 y ${scale}.`);
  }
  if (next.allowedFormats.length === 0) {
    throw new InvalidSettingsError("Debe haber al menos un formato de archivo permitido.");
  }
  next.passingGrade = round3(next.passingGrade);
  next.riskThreshold = round3(next.riskThreshold);
  return next;
}
