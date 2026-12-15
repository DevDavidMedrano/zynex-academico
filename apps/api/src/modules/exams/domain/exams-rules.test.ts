import { describe, expect, it } from "vitest";
import { toMilli } from "../../../shared/kernel/decimal";
import { attemptDeadline, bestAttempt, isLateStart } from "./attempt";
import { assertValidQuiz, type Question, type QuizSettings } from "./quiz";
import { containsKeyword, normalizeText, scoreAttempt, scoreQuestion } from "./scoring";

// Examen t13 de la beta (datos.js:190-198): 10 puntos, automático.
const opt = (id: string, correct = false) => ({ id, text: id, correct });
const q = (over: Partial<Question> & Pick<Question, "id" | "type">): Question => ({
  text: "¿?",
  pointsMilli: toMilli(1),
  options: [],
  keywords: [],
  guide: "",
  ...over,
});
const t13: Question[] = [
  q({ id: "g1", type: "single", pointsMilli: toMilli(2), options: [opt("a"), opt("b", true), opt("c")] }),
  q({ id: "g2", type: "single", pointsMilli: toMilli(2), options: [opt("a"), opt("b", true)] }),
  q({ id: "g3", type: "single", pointsMilli: toMilli(1), options: [opt("v"), opt("f", true)] }),
  q({
    id: "g4",
    type: "multiple",
    pointsMilli: toMilli(3),
    options: [opt("a", true), opt("b", true), opt("c", true), opt("d")],
  }),
  q({ id: "g5", type: "open", pointsMilli: toMilli(2), keywords: ["hipotenusa", "catetos", "cuadrado", "suma"] }),
];

describe("calificación automática (beta calificarExamen, examen t13)", () => {
  it("e27: 2 + 2 + 0 + 2 + 2 = 8", () => {
    const r = scoreAttempt(
      t13,
      {
        g1: "b",
        g2: "b",
        g3: "v",
        g4: ["a", "b"],
        g5: "El cuadrado de la hipotenusa es la suma de los cuadrados de los catetos",
      },
      "automatic",
    );
    expect(r.scores).toEqual({ g1: 2000, g2: 2000, g3: 0, g4: 2000, g5: 2000 });
    expect(r).toMatchObject({ totalMilli: toMilli(8), pending: false });
  });

  it("e28: V/F correcta, múltiple completa y 2 de 4 claves (medio punto) → 9", () => {
    const r = scoreAttempt(
      t13,
      { g1: "b", g2: "b", g3: "f", g4: ["a", "b", "c"], g5: "Es la suma de los catetos." },
      "automatic",
    );
    expect(r.scores.g5).toBe(toMilli(1));
    expect(r.totalMilli).toBe(toMilli(9));
  });

  it("selección múltiple: [a,b,c,d] → 2; solo incorrecta o vacía → 0; 1 de 3 sin redondear a centésimas", () => {
    const g4 = t13[3] as Question;
    expect(scoreQuestion(g4, ["a", "b", "c", "d"], "automatic")).toBe(toMilli(2));
    expect(scoreQuestion(g4, ["d"], "automatic")).toBe(0);
    expect(scoreQuestion(g4, [], "automatic")).toBe(0);
    const one = q({ id: "m", type: "multiple", options: [opt("a", true), opt("b", true), opt("c", true)] });
    expect(scoreQuestion(one, ["a"], "automatic")).toBe(333);
  });

  it("abiertas: en blanco → 0; acentos y mayúsculas no importan; palabra completa (no dentro de otra)", () => {
    const g5 = t13[4] as Question;
    expect(scoreQuestion(g5, "   ", "automatic")).toBe(0);
    expect(scoreQuestion(g5, "HIPOTENUSA y Catétos", "automatic")).toBe(toMilli(1));
    expect(containsKeyword(normalizeText("Hice un resumen"), "suma")).toBe(false);
    expect(containsKeyword(normalizeText("La suma total"), "suma")).toBe(true);
    const three = q({ id: "x", type: "open", pointsMilli: toMilli(3), keywords: ["a1", "b1", "c1", "d1"] });
    expect(scoreQuestion(three, "a1", "automatic")).toBe(toMilli(1));
  });

  it("t14 manual (e29): las de opción se sugieren y la nota queda pendiente", () => {
    const t14: Question[] = [
      q({ id: "r1", type: "single", pointsMilli: toMilli(2), options: [opt("a", true), opt("b")] }),
      q({ id: "r2", type: "multiple", pointsMilli: toMilli(2), options: [opt("a", true), opt("b", true), opt("c")] }),
      q({ id: "r3", type: "open", pointsMilli: toMilli(3), keywords: ["x"] }),
    ];
    const r = scoreAttempt(t14, { r1: "a", r2: ["a", "c"], r3: "x" }, "manual");
    expect(r).toMatchObject({ totalMilli: toMilli(2), pending: true });
    expect(r.scores).toEqual({ r1: 2000, r2: 0, r3: null });
  });
});

describe("reloj del intento y reglas", () => {
  const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 15, h, m));
  it("fin = mínimo entre duración, fecha límite (si bloquea) y cierre; sin ninguno → null", () => {
    expect(attemptDeadline(at(10), 20, { dueAt: at(10, 15), closesAt: null, latePolicy: "block" })).toEqual(at(10, 15));
    expect(attemptDeadline(at(10), 20, { dueAt: at(18), closesAt: null, latePolicy: "block" })).toEqual(at(10, 20));
    expect(attemptDeadline(at(10), 0, { dueAt: at(18), closesAt: null, latePolicy: "allow" })).toBeNull();
    expect(attemptDeadline(at(10), 20, { dueAt: at(9), closesAt: at(10, 10), latePolicy: "allow" })).toEqual(
      at(10, 10),
    );
  });

  it("tardío solo si empezó después de la fecha límite; cuenta el intento más alto", () => {
    expect(isLateStart(at(23, 50), at(23, 59))).toBe(false);
    expect(isLateStart(at(23, 59), at(23, 58))).toBe(true);
    const best = bestAttempt([
      { number: 1, submittedAt: at(10), totalMilli: 9000 },
      { number: 2, submittedAt: at(11), totalMilli: 6000 },
      { number: 3, submittedAt: null, totalMilli: null },
    ]);
    expect(best?.number).toBe(1);
  });

  it("validación: única con 2 correctas, opción vacía y sin preguntas", () => {
    const s: QuizSettings = {
      durationMinutes: 30,
      shuffle: false,
      grading: "automatic",
      showAnswers: "after_due",
      publish: "on_grade",
    };
    expect(() => assertValidQuiz([], s)).toThrow(/al menos una pregunta/);
    expect(() =>
      assertValidQuiz([q({ id: "1", type: "single", options: [opt("a", true), opt("b", true)] })], s),
    ).toThrow(/exactamente una/);
    expect(() =>
      assertValidQuiz(
        [q({ id: "1", type: "single", options: [opt("a", true), { id: "b", text: " ", correct: false }] })],
        s,
      ),
    ).toThrow(/vacía/);
  });
});

describe("bloqueo de contenido con intentos", async () => {
  const { quizContentChanged } = await import("./quiz");
  const settings: QuizSettings = {
    durationMinutes: 20,
    shuffle: false,
    grading: "automatic",
    showAnswers: "after_due",
    publish: "on_grade",
  };
  it("mismo contenido no cuenta como cambio; otro puntaje, opción correcta o duración sí", () => {
    const base = { questions: t13, settings };
    expect(quizContentChanged(base, { questions: t13.map((x) => ({ ...x })), settings: { ...settings } })).toBe(false);
    const morePoints = t13.map((x, i) => (i === 0 ? { ...x, pointsMilli: x.pointsMilli + 500 } : x));
    expect(quizContentChanged(base, { questions: morePoints, settings })).toBe(true);
    expect(quizContentChanged(base, { questions: t13, settings: { ...settings, durationMinutes: 30 } })).toBe(true);
  });
});
