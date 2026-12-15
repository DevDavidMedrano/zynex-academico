import { describe, expect, it } from "vitest";
import { roundForDisplay, toMilli } from "../../../shared/kernel/decimal";
import { DEFAULT_WEIGHTING, finalGrade, isAtRisk, isFailing } from "./final-grade";
import { frozenPenalty, normalizedGrade, qualitativePointsMilli } from "./grade";
import { type RubricCriterion, rescoreForNewRubric, rubricMaxMilli, scoreRubric } from "./rubric";

// Casos de la beta (datos.js, clase m1, escala 10, pesos 30/40/20/10).
const w = DEFAULT_WEIGHTING;

describe("calificación final ponderada (beta finalMateria)", () => {
  it("María: categorías vacías redistribuyen su peso → 8.875 («8.9»)", () => {
    const r = finalGrade(
      [
        { category: "homework", value: 9 },
        { category: "homework", value: null },
        { category: "exams", value: 9 },
        { category: "exams", value: 8 },
        { category: "participation", value: 10 },
      ],
      w,
    );
    expect(r.final).toBeCloseTo(8.875, 10);
    expect(roundForDisplay(r.final as number, 1)).toBe(8.9);
    const sum = r.categories.reduce((s, c) => s + (c.contribution ?? 0), 0);
    expect(sum).toBeCloseTo(8.875, 10);
  });

  it("Juan: sin calificar y no entregado no son cero (8.5); con cero explícito reprueba (5.3125)", () => {
    const base = [
      { category: "exams" as const, value: 8.5 },
      { category: "participation" as const, value: 8.5 },
    ];
    expect(finalGrade(base, w).final).toBeCloseTo(8.5, 10);
    const withZero = finalGrade([...base, { category: "homework", value: 0 }], w).final as number;
    expect(withZero).toBeCloseTo(5.3125, 10);
    expect(roundForDisplay(withZero, 1)).toBe(5.3);
    expect(isFailing(withZero, 6)).toBe(true);
  });

  it("Ana 5.5: reprueba y entra en seguimiento; sin notas → null (no 0)", () => {
    const ana = finalGrade([{ category: "exams", value: 5.5 }], w).final;
    expect(ana).toBe(5.5);
    expect(isAtRisk(ana, 7)).toBe(true);
    expect(isFailing(6, 6)).toBe(false);
    expect(finalGrade([], w).final).toBeNull();
  });

  it("María en escala 0–100: 88.75 («88.8»)", () => {
    const r = finalGrade(
      [
        { category: "homework", value: 90 },
        { category: "exams", value: 85 },
        { category: "participation", value: 100 },
      ],
      w,
    ).final as number;
    expect(r).toBeCloseTo(88.75, 10);
    expect(roundForDisplay(r, 1)).toBe(88.8);
  });
});

describe("normalización, cualitativa y penalización congelada", () => {
  it("90/100 en escala 10 = 9; 7/20 en escala 100 = 35; Bueno = 8.5 u 85 puntos", () => {
    expect(normalizedGrade({ pointsMilli: toMilli(90), penaltyPct: 0 }, toMilli(100), 10)).toBe(9);
    expect(normalizedGrade({ pointsMilli: toMilli(7), penaltyPct: 0 }, toMilli(20), 100)).toBe(35);
    expect(qualitativePointsMilli("good", toMilli(10))).toBe(toMilli(8.5));
    expect(qualitativePointsMilli("good", toMilli(100))).toBe(toMilli(85));
  });

  it("t6: 9/10 tardía con 10 % → 8.1 (escala 10) y 81 (escala 100); 100 % → 0", () => {
    const p = frozenPenalty("penalize", 10, true);
    expect(roundForDisplay(normalizedGrade({ pointsMilli: toMilli(9), ...p }, toMilli(10), 10), 2)).toBe(8.1);
    expect(roundForDisplay(normalizedGrade({ pointsMilli: toMilli(9), ...p }, toMilli(10), 100), 2)).toBe(81);
    expect(normalizedGrade({ pointsMilli: toMilli(9), penaltyPct: 100 }, toMilli(10), 10)).toBe(0);
  });

  it("sin penalización: a tiempo, política «permitir» o versión de corrección", () => {
    expect(frozenPenalty("penalize", 10, false).penaltyPct).toBe(0);
    expect(frozenPenalty("allow", 10, true).penaltyPct).toBe(0);
  });
});

describe("rúbricas (beta e16: 30/30/20/10/10 con [28, 25, 18, 9, 10])", () => {
  const criteria: RubricCriterion[] = [
    { id: "c1", name: "Contenido", description: "", maxMilli: toMilli(30) },
    { id: "c2", name: "Procedimiento", description: "", maxMilli: toMilli(30) },
    { id: "c3", name: "Presentación", description: "", maxMilli: toMilli(20) },
    { id: "c4", name: "Ortografía", description: "", maxMilli: toMilli(10) },
    { id: "c5", name: "Puntualidad", description: "", maxMilli: toMilli(10) },
  ];
  const input = { c1: toMilli(28), c2: toMilli(25), c3: toMilli(18), c4: toMilli(9), c5: toMilli(10) };

  it("total 90/100 = 9.0; un criterio por encima de su máximo se recorta; uno vacío impide guardar", () => {
    const r = scoreRubric(criteria, input);
    expect(r.totalMilli).toBe(toMilli(90));
    expect(rubricMaxMilli(criteria)).toBe(toMilli(100));
    expect(scoreRubric(criteria, { ...input, c5: toMilli(12) }).scores.c5).toBe(toMilli(10));
    expect(() => scoreRubric(criteria, { ...input, c5: null })).toThrow(/Puntualidad/);
  });

  it("Presentación baja a 15 → 87/95 («9.2»); eliminar Ortografía → 81/90 = 9.0; criterio nuevo → revisar", () => {
    const { scores } = scoreRubric(criteria, input);
    const lower = criteria.map((c) => (c.id === "c3" ? { ...c, maxMilli: toMilli(15) } : c));
    const a = rescoreForNewRubric(scores, lower);
    expect(a.totalMilli).toBe(toMilli(87));
    expect(
      roundForDisplay(normalizedGrade({ pointsMilli: a.totalMilli, penaltyPct: 0 }, rubricMaxMilli(lower), 10), 1),
    ).toBe(9.2);
    expect(a.needsReview).toBe(false);
    const without = criteria.filter((c) => c.id !== "c4");
    expect(rescoreForNewRubric(scores, without).totalMilli).toBe(toMilli(81));
    const added = [...criteria, { id: "c6", name: "Extra", description: "", maxMilli: toMilli(10) }];
    const b = rescoreForNewRubric(scores, added);
    expect(b).toMatchObject({ totalMilli: toMilli(90), needsReview: true });
    expect(b.scores.c6).toBeNull();
  });
});

describe("nota desactualizada y bandeja", async () => {
  const { inboxBucket, isStaleGrade } = await import("./grade");
  it("una versión posterior (o tras un registro manual) deja la nota atrás", () => {
    expect(isStaleGrade(1, 2)).toBe(true);
    expect(isStaleGrade(2, 2)).toBe(false);
    expect(isStaleGrade(null, 1)).toBe(true);
    expect(isStaleGrade(null, null)).toBe(false);
  });
  it("bandeja: corrección, por calificar (sin nota o atrasada), borrador y calificada", () => {
    expect(inboxBucket("revision_requested", null, 1)).toBe("revision");
    expect(inboxBucket("submitted", null, 1)).toBe("to_grade");
    expect(inboxBucket("submitted", { published: true, gradedVersion: 1 }, 2)).toBe("to_grade");
    expect(inboxBucket("in_review", { published: false, gradedVersion: 1 }, 1)).toBe("draft");
    expect(inboxBucket("graded", { published: true, gradedVersion: 1 }, 1)).toBe("graded");
  });
});
