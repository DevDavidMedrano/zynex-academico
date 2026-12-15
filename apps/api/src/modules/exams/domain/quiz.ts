import { InvalidQuizError } from "./exams.errors";

export type QuestionType = "single" | "multiple" | "open";

export interface QuizOption {
  id: string;
  text: string;
  correct: boolean;
}

/** Pregunta del examen. Las correctas, claves y guía son secretas: nunca llegan al alumno mientras presenta. */
export interface Question {
  id: string;
  type: QuestionType;
  text: string;
  pointsMilli: number;
  options: QuizOption[];
  /** Palabras o frases clave (abiertas con calificación automática). */
  keywords: string[];
  /** Respuesta esperada: solo la ve el docente. */
  guide: string;
}

export interface QuizSettings {
  /** Minutos; 0 = sin límite. */
  durationMinutes: number;
  shuffle: boolean;
  grading: "automatic" | "manual";
  /** «after_due»: el alumno ve las correctas con la nota publicada y pasada la fecha límite; «never»: nunca. */
  showAnswers: "after_due" | "never";
  /** «on_grade»: la nota automática se publica sola; «batch»: queda en borrador para publicar en lote. */
  publish: "on_grade" | "batch";
}

export const quizMaxMilli = (questions: readonly Question[]) => questions.reduce((s, q) => s + q.pointsMilli, 0);

const fail = (message: string): never => {
  throw new InvalidQuizError(message);
};

/** Validaciones del creador (beta validarExamen, app.js:1426-1441). */
export function assertValidQuiz(questions: readonly Question[], settings: QuizSettings): void {
  if (questions.length === 0) fail("El examen necesita al menos una pregunta.");
  if (questions.length > 100) fail("El examen admite como máximo 100 preguntas.");
  if (!Number.isInteger(settings.durationMinutes) || settings.durationMinutes < 0 || settings.durationMinutes > 300) {
    fail("La duración debe estar entre 0 (sin límite) y 300 minutos.");
  }
  questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.text.trim()) fail(`La pregunta ${n} no tiene enunciado.`);
    if (q.pointsMilli <= 0) fail(`La pregunta ${n} debe valer más de 0 puntos.`);
    if (q.type === "open") return;
    if (q.options.length < 2) fail(`La pregunta ${n} necesita al menos 2 opciones.`);
    if (q.options.some((o) => !o.text.trim())) fail(`La pregunta ${n} tiene una opción vacía.`);
    const correct = q.options.filter((o) => o.correct).length;
    if (q.type === "single" && correct !== 1) fail(`La pregunta ${n} debe tener exactamente una opción correcta.`);
    if (q.type === "multiple" && correct < 1) fail(`La pregunta ${n} debe tener al menos una opción correcta.`);
  });
}

/**
 * ¿Cambió el contenido evaluable del examen (preguntas o configuración)? Comparación campo a campo: con intentos, solo se
 * permite cambiar los datos de la actividad (fechas, título…), nunca lo que afecta la calificación.
 */
export function quizContentChanged(
  prev: { questions: readonly Question[]; settings: QuizSettings },
  next: { questions: readonly Question[]; settings: QuizSettings },
): boolean {
  const s = (x: QuizSettings) => [x.durationMinutes, x.shuffle, x.grading, x.showAnswers, x.publish].join("|");
  if (s(prev.settings) !== s(next.settings)) return true;
  if (prev.questions.length !== next.questions.length) return true;
  const q = (x: Question) =>
    JSON.stringify([
      x.id,
      x.type,
      x.text,
      x.pointsMilli,
      x.options.map((o) => [o.id, o.text, o.correct]),
      x.keywords,
      x.guide,
    ]);
  return prev.questions.some((p, i) => q(p) !== q(next.questions[i] as Question));
}
