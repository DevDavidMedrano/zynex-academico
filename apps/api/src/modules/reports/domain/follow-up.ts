import { isBelowAttendanceThreshold } from "../../attendance";

export type FollowUpReason = "low_average" | "attendance" | "missing_work";

/** Umbral de «no entregadas» para seguimiento (beta app.js:1266-1269). */
export const MISSING_WORK_THRESHOLD = 2;

/**
 * Motivos de seguimiento (beta; la misma regla en Inicio y Reportes, decisión del director):
 * promedio < umbral, asistencia < umbral (% exacto), ≥ 2 actividades no entregadas. Sin datos no hay motivo.
 */
export function followUpReasons(
  input: { final: number | null; attendance: number | null; missing: number },
  thresholds: { risk: number; attendance: number },
): FollowUpReason[] {
  const reasons: FollowUpReason[] = [];
  if (input.final !== null && input.final < thresholds.risk) reasons.push("low_average");
  if (isBelowAttendanceThreshold(input.attendance, thresholds.attendance)) reasons.push("attendance");
  if (input.missing >= MISSING_WORK_THRESHOLD) reasons.push("missing_work");
  return reasons;
}

/**
 * % de entregas: actividades con entrega (o nota) entre las que ya se podían evaluar (con entrega, nota o vencidas).
 * Exentas y aún en plazo sin entregar no cuentan. Null si no hay ninguna evaluable.
 */
export function deliveryRate(cells: readonly { mark: "EX" | "SC" | "NE" | "PENDING" | null; value: number | null }[]) {
  const delivered = cells.filter((c) => c.value !== null || c.mark === "SC").length;
  const due = delivered + cells.filter((c) => c.mark === "NE").length;
  return due === 0 ? null : (delivered / due) * 100;
}
