import type { QuestionType, StudentExamSummary } from "@zynex/contracts";
import type { AnswerValue } from "../api/exams-api";

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single: "Opción única",
  multiple: "Selección múltiple",
  open: "Abierta",
};

/** «1 punto», «2.5 puntos». */
export function pointsText(points: number): string {
  const n = points.toLocaleString("es-MX", { maximumFractionDigits: 3 });
  return `${n} ${points === 1 ? "punto" : "puntos"}`;
}

export function durationText(minutes: number): string {
  if (minutes === 0) return "Sin límite de tiempo";
  return `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
}

export function attemptsText(used: number, max: number): string {
  return max === 0 ? `${used} · ilimitados` : `${used} de ${max}`;
}

/** Una pregunta cuenta como respondida con una opción, al menos una casilla o texto no vacío. */
export function isAnswered(value: AnswerValue | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  return Array.isArray(value) ? value.length > 0 : value.trim().length > 0;
}

/** Grupos de la lista del alumno (beta app.js:2222-2251), en el orden en que se muestran. */
export const STUDENT_GROUPS: { title: string; states: StudentExamSummary["state"][] }[] = [
  { title: "En curso", states: ["in_progress"] },
  { title: "Disponibles para presentar", states: ["available"] },
  { title: "Próximamente", states: ["upcoming"] },
  { title: "Presentados", states: ["submitted", "exempt"] },
  { title: "Vencidos sin presentar", states: ["overdue"] },
];

/** «12:05» o «1:02:05» para el temporizador. */
export function clockText(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Texto para lectores de pantalla: «12 minutos y 5 segundos». */
export function clockSpeech(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  const parts = [];
  if (m) parts.push(`${m} ${m === 1 ? "minuto" : "minutos"}`);
  if (sec || !m) parts.push(`${sec} ${sec === 1 ? "segundo" : "segundos"}`);
  return parts.join(" y ");
}
