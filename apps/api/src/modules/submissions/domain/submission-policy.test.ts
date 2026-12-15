import { describe, expect, it } from "vitest";
import type { Submission, SubmissionVersion } from "./submission";
import { decideSubmission, type PolicyAssignment, studentStatus, teacherCell } from "./submission-policy";

// Casos tomados de la beta (datos.js / app.js); «ahora» siempre es H, nunca la hora real.
const H = new Date("2026-12-15T12:00:00Z");
const at = (ms: number) => new Date(H.getTime() + ms);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

const assignment = (over: Partial<PolicyAssignment> = {}): PolicyAssignment => ({
  submissionModes: ["files"],
  availableFrom: at(-10 * DAY),
  dueAt: at(2 * DAY),
  closesAt: null,
  latePolicy: "allow",
  maxAttempts: 2,
  ...over,
});
const version = (n: number, late = false): SubmissionVersion => ({
  number: n,
  receiptNumber: `ZX-2026-00000${n}`,
  late,
  submittedAt: at(-DAY),
  submittedBy: "a1",
  text: "",
  links: [],
  comment: "",
  fileIds: ["f"],
});
const submission = (over: Partial<Submission> = {}): Pick<Submission, "status" | "versions" | "revision"> => ({
  status: "submitted",
  versions: [version(1)],
  revision: null,
  ...over,
});

describe("política de entrega (beta reglaEntrega)", () => {
  it("t10: tardías permitidas, vencida pero antes del cierre → se acepta como tardía; después del cierre → cerrada", () => {
    const t10 = assignment({ dueAt: at(-DAY), closesAt: at(4 * DAY) });
    expect(decideSubmission(t10, null, H)).toEqual({ allowed: true, late: true, revision: false });
    expect(decideSubmission(t10, null, at(5 * DAY))).toMatchObject({ allowed: false, reason: "CLOSED" });
  });

  it("t9: tardías bloqueadas → a tiempo antes del límite; un minuto después, bloqueada", () => {
    const t9 = assignment({ latePolicy: "block" });
    expect(decideSubmission(t9, null, H)).toEqual({ allowed: true, late: false, revision: false });
    expect(decideSubmission(t9, null, at(2 * DAY + MIN))).toMatchObject({ allowed: false, reason: "LATE_NOT_ALLOWED" });
  });

  it("justo a la hora límite es a tiempo; justo a la hora de cierre todavía se acepta (tardía)", () => {
    expect(decideSubmission(assignment({ dueAt: H }), null, H)).toMatchObject({ allowed: true, late: false });
    expect(decideSubmission(assignment({ dueAt: at(-DAY), closesAt: H }), null, H)).toMatchObject({ late: true });
  });

  it("presencial, todavía no disponible y exento → bloqueadas", () => {
    expect(decideSubmission(assignment({ submissionModes: ["in_person"] }), null, H)).toMatchObject({
      reason: "IN_PERSON",
    });
    expect(decideSubmission(assignment({ availableFrom: at(60 * MIN) }), null, H)).toMatchObject({
      reason: "NOT_YET_AVAILABLE",
    });
    expect(decideSubmission(assignment(), submission({ status: "exempt", versions: [] }), H)).toMatchObject({
      reason: "EXEMPT",
    });
  });

  it("intentos: 2 de 2 bloquea; 1 de 2 permite; 0 = ilimitados", () => {
    const two = submission({ versions: [version(1), version(2)] });
    expect(decideSubmission(assignment(), two, H)).toMatchObject({ reason: "NO_ATTEMPTS_LEFT" });
    expect(decideSubmission(assignment(), submission(), H)).toMatchObject({ allowed: true });
    const five = submission({ versions: [1, 2, 3, 4, 5].map((n) => version(n)) });
    expect(decideSubmission(assignment({ maxAttempts: 0 }), five, H)).toMatchObject({ allowed: true });
  });

  it("en revisión → bloqueada", () => {
    expect(decideSubmission(assignment(), submission({ status: "in_review" }), H)).toMatchObject({
      reason: "IN_REVIEW",
    });
  });

  it("e18 en corrección: se acepta sin contar intentos ni tardía hasta el nuevo plazo, aunque la actividad venció", () => {
    const revision = { instructions: "Corrige", dueAt: at(2 * DAY), requestedAt: H, requestedBy: "t" };
    const e18 = submission({ status: "revision_requested", versions: [version(1), version(2)], revision });
    const expired = assignment({ dueAt: at(-DAY), latePolicy: "allow" });
    expect(decideSubmission(expired, e18, H)).toEqual({ allowed: true, late: false, revision: true });
    expect(decideSubmission(expired, e18, at(3 * DAY))).toMatchObject({ reason: "REVISION_EXPIRED" });
  });
});

describe("estado que ve el alumno (beta estadoAlumno)", () => {
  it("borrador no cuenta: pendiente antes del límite y vencida después", () => {
    const draft = submission({ status: "draft", versions: [] });
    expect(studentStatus(assignment(), draft, H)).toBe("pending");
    expect(studentStatus(assignment(), draft, at(3 * DAY))).toBe("overdue");
  });

  it("entregada a tiempo, tardía, nota sin publicar (en revisión) y publicada (calificada)", () => {
    expect(studentStatus(assignment(), submission(), H)).toBe("submitted");
    expect(studentStatus(assignment(), submission({ versions: [version(1, true)] }), H)).toBe("late");
    expect(studentStatus(assignment(), submission(), H, { hasGrade: true, published: false })).toBe("in_review");
    expect(studentStatus(assignment(), submission(), H, { hasGrade: true, published: true })).toBe("graded");
  });

  it("t4 presencial vencida sin entrega: el alumno ve «en revisión» y el docente «SC»", () => {
    const t4 = assignment({ submissionModes: ["in_person"], dueAt: at(-DAY) });
    expect(studentStatus(t4, null, H)).toBe("in_review");
    expect(teacherCell(t4, null, H)).toBe("SC");
  });

  it("en corrección se muestra «en corrección» aunque conserve la nota publicada (decisión del usuario)", () => {
    const revision = { instructions: "x", dueAt: at(DAY), requestedAt: H, requestedBy: "t" };
    const s = submission({ status: "revision_requested", revision });
    expect(studentStatus(assignment(), s, H, { hasGrade: true, published: true })).toBe("revision_requested");
  });
});

describe("celda del docente (beta celdaNota)", () => {
  it("NE vencida sin entrega, SC con versiones, · en plazo, EX exento", () => {
    expect(teacherCell(assignment({ dueAt: at(-DAY) }), null, H)).toBe("NE");
    expect(teacherCell(assignment(), submission({ versions: [version(1), version(2)] }), H)).toBe("SC");
    expect(teacherCell(assignment(), null, H)).toBe("PENDING");
    expect(teacherCell(assignment(), submission({ status: "exempt", versions: [] }), H)).toBe("EX");
  });
});
