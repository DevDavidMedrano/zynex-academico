import { ReviewAttemptBodySchema } from "@zynex/contracts";

/**
 * Puntos por pregunta al revisar un intento: obligatorios, de 0 al valor de la pregunta y en pasos de 0.5 (mismas
 * reglas que aplica el servidor). Los campos llegan como texto del `<input type="number">`.
 */
export function parseReviewScores(
  questions: { id: string; points: number }[],
  raw: Record<string, string>,
): { scores: Record<string, number>; errors: Record<string, string> } {
  const scores: Record<string, number> = {};
  const errors: Record<string, string> = {};
  for (const q of questions) {
    const text = (raw[q.id] ?? "").trim().replace(",", ".");
    const value = Number(text);
    if (!text || !Number.isFinite(value)) errors[q.id] = "Escribe los puntos.";
    else if (value < 0 || value > q.points) errors[q.id] = `Debe estar entre 0 y ${q.points}.`;
    else if (Math.abs(value * 2 - Math.round(value * 2)) > 1e-9) errors[q.id] = "Usa pasos de 0.5.";
    else scores[q.id] = value;
  }
  // El cuerpo final se valida con el contrato del servidor.
  const check = ReviewAttemptBodySchema.shape.scores.safeParse(scores);
  if (!check.success && Object.keys(errors).length === 0) {
    for (const i of check.error.issues) errors[String(i.path[0] ?? "")] = i.message;
  }
  return { scores, errors };
}

/** Suma exacta (en milésimas) de los puntos válidos escritos, para el total en vivo. */
export function liveTotal(raw: Record<string, string>): number {
  const milli = Object.values(raw).reduce((s, v) => {
    const n = Number(v.trim().replace(",", "."));
    return v.trim() && Number.isFinite(n) ? s + Math.round(n * 1000) : s;
  }, 0);
  return milli / 1000;
}
