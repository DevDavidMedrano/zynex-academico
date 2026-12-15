import type { Question } from "./quiz";

/** Respuesta del alumno: id de opción (única), ids (múltiple) o texto (abierta). */
export type Answer = string | string[];

const HALF_POINT = 500;

/** Minúsculas, sin acentos ni signos; espacios simples (beta app.js:1422). */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** La clave aparece como palabra o frase completa (decisión del usuario: «suma» no cuenta dentro de «resumen»). */
export function containsKeyword(normalizedAnswer: string, keyword: string): boolean {
  const key = normalizeText(keyword);
  if (!key) return false;
  return ` ${normalizedAnswer} `.includes(` ${key} `);
}

/**
 * Puntaje automático de una pregunta en milésimas (beta calificarExamen, app.js:1445-1462):
 * - única: todo o nada;
 * - múltiple: max(0, (aciertos − errores) / correctas) × puntos (no marcar una correcta no es error);
 * - abierta en blanco: 0; con claves y calificación automática: proporcional a las claves encontradas, al medio punto;
 * - abierta sin claves o en modo manual: null (pendiente de revisión).
 */
export function scoreQuestion(q: Question, answer: Answer | undefined, grading: "automatic" | "manual"): number | null {
  if (q.type === "single") {
    const chosen = typeof answer === "string" ? answer : undefined;
    return q.options.some((o) => o.correct && o.id === chosen) ? q.pointsMilli : 0;
  }
  if (q.type === "multiple") {
    const chosen = new Set(Array.isArray(answer) ? answer : []);
    const correct = q.options.filter((o) => o.correct);
    const hits = correct.filter((o) => chosen.has(o.id)).length;
    const errors = q.options.filter((o) => !o.correct && chosen.has(o.id)).length;
    return Math.round(Math.max(0, (hits - errors) / correct.length) * q.pointsMilli);
  }
  const text = typeof answer === "string" ? normalizeText(answer) : "";
  if (!text) return 0;
  if (grading === "manual" || q.keywords.length === 0) return null;
  const found = q.keywords.filter((k) => containsKeyword(text, k)).length;
  return Math.round((q.pointsMilli * found) / q.keywords.length / HALF_POINT) * HALF_POINT;
}

/**
 * Calificación del intento: suma de puntajes (los pendientes cuentan 0 mientras tanto). En modo manual la nota queda
 * pendiente aunque todo sea de opción (las de opción se calculan como sugerencia).
 */
export function scoreAttempt(
  questions: readonly Question[],
  answers: Readonly<Record<string, Answer>>,
  grading: "automatic" | "manual",
): { scores: Record<string, number | null>; totalMilli: number; pending: boolean } {
  const scores: Record<string, number | null> = {};
  let total = 0;
  let anyNull = false;
  for (const q of questions) {
    const s = scoreQuestion(q, answers[q.id], grading);
    scores[q.id] = s;
    if (s === null) anyNull = true;
    else total += s;
  }
  return { scores, totalMilli: total, pending: grading === "manual" || anyNull };
}
