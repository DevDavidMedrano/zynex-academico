import { describe, expect, it } from "vitest";
import { type Assignment, assertValidAssignment, isRecipient, isVisible } from "./assignment";

const H = new Date("2026-12-15T12:00:00Z");
const at = (ms: number) => new Date(H.getTime() + ms);
const DAY = 86_400_000;

const base = (over: Partial<Assignment> = {}): Assignment => ({
  id: "t1",
  institutionId: "i",
  courseId: "c",
  termId: "p1",
  kind: "homework",
  title: "Ejercicios",
  instructions: "",
  publication: "published",
  publishAt: null,
  availableFrom: H,
  dueAt: at(7 * DAY),
  closesAt: null,
  submissionModes: ["files"],
  maxAttempts: 2,
  latePolicy: "allow",
  latePenaltyPct: 10,
  recipients: { mode: "group" },
  evaluation: "numeric",
  maxPointsMilli: 10_000,
  rubric: null,
  links: [],
  createdBy: "doc",
  createdAt: H,
  ...over,
});

describe("validación de la actividad (beta, casos 37–44)", () => {
  it("rechaza crear con fecha límite pasada, pero acepta editar sin cambiarla", () => {
    expect(() => assertValidAssignment(base({ dueAt: at(-60_000) }), H, null)).toThrow(/ya pasó/);
    const old = at(-DAY);
    expect(() =>
      assertValidAssignment(base({ dueAt: old, availableFrom: at(-2 * DAY) }), H, { dueAt: old }),
    ).not.toThrow();
  });

  it("rechaza cierre antes del límite, inicio después del límite y programada en el pasado", () => {
    expect(() => assertValidAssignment(base({ closesAt: at(DAY) }), H, null)).toThrow(/cierre/);
    expect(() => assertValidAssignment(base({ availableFrom: at(8 * DAY) }), H, null)).toThrow(/Disponible/);
    expect(() => assertValidAssignment(base({ publication: "scheduled", publishAt: at(-DAY) }), H, null)).toThrow(
      /programada/,
    );
  });

  it("rechaza «alumnos específicos» sin alumnos y sin formas de entrega", () => {
    expect(() => assertValidAssignment(base({ recipients: { mode: "students", studentIds: [] } }), H, null)).toThrow();
    expect(() => assertValidAssignment(base({ submissionModes: [] }), H, null)).toThrow(/forma de entrega/);
  });
});

describe("visibilidad y destinatarios", () => {
  it("programada se vuelve visible cuando llega su hora; borrador nunca", () => {
    const scheduled = base({ publication: "scheduled", publishAt: at(DAY) });
    expect(isVisible(scheduled, H)).toBe(false);
    expect(isVisible(scheduled, at(DAY))).toBe(true);
    expect(isVisible(base({ publication: "draft" }), at(30 * DAY))).toBe(false);
  });

  it("modo alumnos: solo los elegidos e inscritos", () => {
    const a = base({ recipients: { mode: "students", studentIds: ["a1"] } });
    expect(isRecipient(a, "a1", true)).toBe(true);
    expect(isRecipient(a, "a2", true)).toBe(false);
    expect(isRecipient(a, "a1", false)).toBe(false);
  });
});
