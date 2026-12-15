import type { Submission } from "./submission";

/** Lo que la regla necesita de la actividad (tipo estructural: el dominio no depende de otro módulo). */
export interface PolicyAssignment {
  submissionModes: readonly string[];
  availableFrom: Date;
  dueAt: Date;
  closesAt: Date | null;
  latePolicy: "allow" | "block" | "penalize";
  maxAttempts: number;
}
type TimedAssignment = Pick<PolicyAssignment, "dueAt" | "submissionModes">;
/** Lo mínimo de una entrega que usan las reglas (así las reutiliza calificación sin depender del tipo completo). */
export type PolicySubmission = {
  status: Submission["status"];
  versions: readonly { late: boolean }[];
  revision: { dueAt: Date } | null;
} | null;

export type BlockReason =
  | "IN_PERSON"
  | "NOT_YET_AVAILABLE"
  | "EXEMPT"
  | "REVISION_EXPIRED"
  | "IN_REVIEW"
  | "NO_ATTEMPTS_LEFT"
  | "LATE_NOT_ALLOWED"
  | "CLOSED";

export type SubmissionDecision =
  { allowed: true; late: boolean; revision: boolean } | { allowed: false; reason: BlockReason; message: string };

const blocked = (reason: BlockReason, message: string): SubmissionDecision => ({ allowed: false, reason, message });
const isInPersonOnly = (a: Pick<PolicyAssignment, "submissionModes">) =>
  a.submissionModes.length === 1 && a.submissionModes[0] === "in_person";

/**
 * ¿Puede el alumno enviar una versión ahora? Mismo orden que la beta (`reglaEntrega`, app.js:756-769).
 * - Justo a la hora límite todavía es a tiempo (`<=`); justo a la hora de cierre todavía se acepta (`>` para cerrar).
 * - En corrección: se puede enviar hasta el nuevo plazo, nunca como tardía y sin contar intentos.
 */
export function decideSubmission(
  a: PolicyAssignment,
  s: PolicySubmission,
  now: Date,
  /** Hay una nota vigente (también un registro manual): no se reenvía salvo que haya corrección solicitada. */
  graded = false,
): SubmissionDecision {
  const t = now.getTime();
  if (isInPersonOnly(a)) return blocked("IN_PERSON", "Actividad presencial: se evalúa en clase.");
  if (a.availableFrom.getTime() > t) return blocked("NOT_YET_AVAILABLE", "La actividad todavía no está disponible.");
  if (s?.status === "exempt") return blocked("EXEMPT", "Estás exento de esta actividad.");
  if (s?.status === "revision_requested" && s.revision) {
    if (t <= s.revision.dueAt.getTime()) return { allowed: true, late: false, revision: true };
    return blocked("REVISION_EXPIRED", "El plazo de corrección venció.");
  }
  if (s?.status === "in_review" || s?.status === "graded" || graded) {
    return blocked("IN_REVIEW", "Tu entrega ya está en evaluación.");
  }
  const used = s?.versions.length ?? 0;
  if (a.maxAttempts > 0 && used >= a.maxAttempts) {
    return blocked("NO_ATTEMPTS_LEFT", `Usaste ${used} de ${a.maxAttempts} intentos.`);
  }
  if (t <= a.dueAt.getTime()) return { allowed: true, late: false, revision: false };
  if (a.latePolicy === "block") return blocked("LATE_NOT_ALLOWED", "Esta actividad no acepta entregas tardías.");
  if (a.closesAt && t > a.closesAt.getTime()) return blocked("CLOSED", "La actividad ya cerró.");
  return { allowed: true, late: true, revision: false };
}

/** Fecha límite efectiva: el nuevo plazo cuando hay corrección pendiente. */
export function effectiveDueAt(a: Pick<PolicyAssignment, "dueAt">, s: PolicySubmission): Date {
  return s?.status === "revision_requested" && s.revision ? s.revision.dueAt : a.dueAt;
}

export type StudentStatus =
  "pending" | "overdue" | "in_person" | "submitted" | "late" | "in_review" | "revision_requested" | "graded" | "exempt";

/**
 * Estado que ve el alumno (beta `estadoAlumno`, app.js:197-209). `hasPublishedGrade` y `hasGrade` llegan en la Fase 3.
 * Un borrador no cuenta como entrega.
 */
export function studentStatus(
  a: TimedAssignment,
  s: PolicySubmission,
  now: Date,
  grade: { hasGrade: boolean; published: boolean } = { hasGrade: false, published: false },
): StudentStatus {
  if (s?.status === "exempt") return "exempt";
  // Con corrección pendiente se conserva la nota anterior, pero el estado que importa es «en corrección».
  if (s?.status === "revision_requested") return "revision_requested";
  if (grade.published) return "graded";
  if ((s?.versions.length ?? 0) === 0 && !grade.hasGrade) {
    const past = now.getTime() > effectiveDueAt(a, s).getTime();
    if (isInPersonOnly(a)) return past ? "in_review" : "in_person";
    return past ? "overdue" : "pending";
  }
  if (grade.hasGrade || s?.status === "in_review" || s?.status === "graded") return "in_review";
  return s?.versions.at(-1)?.late ? "late" : "submitted";
}

/** Celda del concentrado del docente sin nota: EX exento, SC sin calificar, NE no entregado, «·» en plazo. */
export type GradeCell = "EX" | "SC" | "NE" | "PENDING";

export function teacherCell(a: TimedAssignment, s: PolicySubmission, now: Date): GradeCell {
  if (s?.status === "exempt") return "EX";
  const past = now.getTime() > a.dueAt.getTime();
  if ((s?.versions.length ?? 0) > 0 || (isInPersonOnly(a) && past)) return "SC";
  return past ? "NE" : "PENDING";
}
