// API pública del módulo de asistencia.
export type { AttendanceRow } from "./application/ports/attendance.port";
export {
  type AttendanceStatus,
  type AttendanceSummary,
  isBelowAttendanceThreshold,
  summarize,
} from "./domain/attendance";
