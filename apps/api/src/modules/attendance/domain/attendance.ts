import { ValidationError } from "../../../shared/kernel/domain-error";

export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = ["present", "late", "absent", "excused"];

export class InvalidRollCallError extends ValidationError {
  override readonly code: string = "INVALID_ROLL_CALL";
}

export interface AttendanceSummary {
  present: number;
  late: number;
  absent: number;
  excused: number;
  total: number;
  /** % exacto (sin redondear); null si no hay registros (nunca 0). */
  percentage: number | null;
}

/**
 * Porcentaje de asistencia (beta asistenciaDe): (presentes + retardos + justificadas) / registros del alumno.
 * Solo cuentan los días en que el alumno aparece (un alumno inscrito tarde no acumula faltas de antes).
 */
export function summarize(statuses: readonly AttendanceStatus[]): AttendanceSummary {
  const count = (s: AttendanceStatus) => statuses.filter((x) => x === s).length;
  const present = count("present");
  const late = count("late");
  const absent = count("absent");
  const excused = count("excused");
  const total = statuses.length;
  return {
    present,
    late,
    absent,
    excused,
    total,
    percentage: total === 0 ? null : ((present + late + excused) / total) * 100,
  };
}

/** Bajo el umbral de la escuela (en %; compara el valor exacto: 84.6 % < 85 %). Sin registros no hay alerta. */
export const isBelowAttendanceThreshold = (percentage: number | null, threshold: number) =>
  percentage !== null && percentage < threshold;

/**
 * Pase de lista (decisión del usuario): no se registran fechas futuras y cada alumno inscrito necesita un estado
 * explícito (sin «presente» implícito como en la beta).
 */
export function assertValidRollCall(
  date: string,
  today: string,
  enrolled: readonly string[],
  entries: readonly { studentId: string; status: string }[],
): void {
  if (date > today) throw new InvalidRollCallError("No se puede registrar asistencia de una fecha futura.");
  const byStudent = new Map(entries.map((e) => [e.studentId, e.status]));
  if (entries.length !== byStudent.size) throw new InvalidRollCallError("Hay alumnos repetidos en la lista.");
  const enrolledSet = new Set(enrolled);
  if (entries.some((e) => !enrolledSet.has(e.studentId))) {
    throw new InvalidRollCallError("Algún alumno no está inscrito en la clase.");
  }
  const missing = enrolled.filter((id) => !byStudent.has(id));
  if (missing.length > 0) {
    throw new InvalidRollCallError(`Falta marcar a ${missing.length} alumno(s).`, { studentIds: missing });
  }
  if (entries.some((e) => !ATTENDANCE_STATUSES.includes(e.status as AttendanceStatus))) {
    throw new InvalidRollCallError("Estado de asistencia no válido.");
  }
}
