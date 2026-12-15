import { fromMilli } from "../../../shared/kernel/decimal";
import type { Question } from "../domain/quiz";

/** Pregunta completa para el docente. */
export const toTeacherQuestion = (q: Question) => ({
  id: q.id,
  type: q.type,
  text: q.text,
  points: fromMilli(q.pointsMilli),
  options: q.options.map((o) => ({ id: o.id, text: o.text, correct: o.correct })),
  keywords: q.keywords,
  guide: q.guide,
});

/** Pregunta para presentar: lista explícita de campos, sin correctas, claves ni guía (AGENTS §17). */
export const toStudentQuestion = (q: Question, optionOrder: readonly string[] | undefined) => {
  const byId = new Map(q.options.map((o) => [o.id, o]));
  const ordered = (optionOrder ?? q.options.map((o) => o.id)).flatMap((id) => {
    const o = byId.get(id);
    return o ? [{ id: o.id, text: o.text }] : [];
  });
  return { id: q.id, type: q.type, text: q.text, points: fromMilli(q.pointsMilli), options: ordered };
};
