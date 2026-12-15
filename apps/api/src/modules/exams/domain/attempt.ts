import type { Answer } from "./scoring";

export interface Attempt {
  id: string;
  institutionId: string;
  assignmentId: string;
  studentId: string;
  number: number;
  startedAt: Date;
  /** Fin según el servidor (null = sin límite). */
  endsAt: Date | null;
  submittedAt: Date | null;
  autoSubmitted: boolean;
  late: boolean;
  answers: Record<string, Answer>;
  /** Orden de preguntas y de opciones de este intento (barajado si el examen lo pide). */
  questionOrder: string[];
  optionOrder: Record<string, string[]>;
  scores: Record<string, number | null> | null;
  totalMilli: number | null;
  pending: boolean;
  /** Número de versión (con folio) creada al enviar. */
  versionNumber: number | null;
}

/** Margen para respuestas que llegan justo después del fin (latencia de red). */
export const ANSWER_GRACE_MS = 10_000;

/**
 * Fin del intento en el servidor (beta finExamen, app.js:1464-1469): el menor entre inicio + duración, la fecha límite
 * (si la actividad no acepta tardías) y el cierre definitivo. Null si no aplica ninguno.
 */
export function attemptDeadline(
  startedAt: Date,
  durationMinutes: number,
  a: { dueAt: Date; closesAt: Date | null; latePolicy: "allow" | "block" | "penalize" },
): Date | null {
  const limits: number[] = [];
  if (durationMinutes > 0) limits.push(startedAt.getTime() + durationMinutes * 60_000);
  if (a.latePolicy === "block") limits.push(a.dueAt.getTime());
  if (a.closesAt) limits.push(a.closesAt.getTime());
  return limits.length ? new Date(Math.min(...limits)) : null;
}

export const isExpired = (a: Pick<Attempt, "endsAt">, now: Date) =>
  a.endsAt !== null && now.getTime() >= a.endsAt.getTime();

/** Se aceptan respuestas hasta el fin más un margen de gracia; nunca después de enviado. */
export function acceptsAnswers(a: Pick<Attempt, "endsAt" | "submittedAt">, now: Date): boolean {
  if (a.submittedAt) return false;
  return a.endsAt === null || now.getTime() <= a.endsAt.getTime() + ANSWER_GRACE_MS;
}

/** El intento es tardío si empezó después de la fecha límite (decisión del director: no penaliza a quien empezó a tiempo). */
export const isLateStart = (startedAt: Date, dueAt: Date) => startedAt.getTime() > dueAt.getTime();

/**
 * Cuenta la nota más alta (decisión del usuario). Un intento pendiente de revisión participa con su puntaje parcial,
 * y si resulta el mejor la nota queda pendiente.
 */
export function bestAttempt<T extends Pick<Attempt, "submittedAt" | "totalMilli" | "number">>(
  attempts: readonly T[],
): T | null {
  const done = attempts.filter((a) => a.submittedAt && a.totalMilli !== null);
  if (done.length === 0) return null;
  return done.reduce((best, a) => ((a.totalMilli ?? 0) > (best.totalMilli ?? 0) ? a : best));
}

/**
 * Momento en que el examen queda cerrado para todos: el cierre definitivo o, si no acepta tardías, la fecha límite.
 * Null si nunca cierra (acepta tardías sin cierre definitivo).
 */
export function examClosesAt(a: {
  dueAt: Date;
  closesAt: Date | null;
  latePolicy: "allow" | "block" | "penalize";
}): Date | null {
  return a.closesAt ?? (a.latePolicy === "block" ? a.dueAt : null);
}

/**
 * ¿Puede el alumno ver las respuestas correctas? (decisión del usuario + revisión de seguridad) Solo con su nota publicada,
 * si el docente no las ocultó y cuando el examen ya **cerró para todos** (más la gracia): nadie puede seguir presentándolo.
 * Con la política por defecto («cerrar examen») coincide con «pasada la fecha límite».
 */
export function canRevealAnswers(
  showAnswers: "after_due" | "never",
  gradePublished: boolean,
  a: { dueAt: Date; closesAt: Date | null; latePolicy: "allow" | "block" | "penalize" },
  now: Date,
): boolean {
  const closes = examClosesAt(a);
  return (
    showAnswers === "after_due" &&
    gradePublished &&
    closes !== null &&
    now.getTime() > closes.getTime() + ANSWER_GRACE_MS
  );
}
