import { InvalidAssignmentError } from "./assignments.errors";

export const ASSIGNMENT_KINDS = ["homework", "practice", "project", "exam", "participation"] as const;
export type AssignmentKind = (typeof ASSIGNMENT_KINDS)[number];

/** Categoría de ponderación: en la beta sale del tipo (tarea y práctica cuentan como tareas). */
export type GradeCategory = "homework" | "exams" | "projects" | "participation";
const CATEGORY_BY_KIND: Record<AssignmentKind, GradeCategory> = {
  homework: "homework",
  practice: "homework",
  project: "projects",
  exam: "exams",
  participation: "participation",
};
export const categoryOf = (kind: AssignmentKind): GradeCategory => CATEGORY_BY_KIND[kind];

export type Publication = "draft" | "scheduled" | "published";
export type LatePolicy = "allow" | "block" | "penalize";
/** `quiz` = examen en línea (se presenta en el módulo de exámenes; no se combina con otras formas). */
export type SubmissionMode = "files" | "text" | "links" | "in_person" | "quiz";
export type Evaluation = "numeric" | "qualitative" | "rubric" | "quiz";

/** Criterio de rúbrica de la actividad (puntos en milésimas). */
export interface AssignmentCriterion {
  id: string;
  name: string;
  description: string;
  maxMilli: number;
}

export interface Assignment {
  id: string;
  institutionId: string;
  courseId: string;
  termId: string;
  kind: AssignmentKind;
  title: string;
  instructions: string;
  publication: Publication;
  publishAt: Date | null;
  availableFrom: Date;
  dueAt: Date;
  closesAt: Date | null;
  submissionModes: SubmissionMode[];
  /** 0 = ilimitados. */
  maxAttempts: number;
  latePolicy: LatePolicy;
  latePenaltyPct: number;
  /** Destinatarios: todo el grupo (inscritos de la clase) o alumnos específicos. Equipos: fase posterior. */
  recipients: { mode: "group" } | { mode: "students"; studentIds: string[] };
  evaluation: Evaluation;
  /** Milésimas (ADR 0003). */
  maxPointsMilli: number;
  /** Solo con `evaluation = rubric`; entonces `maxPointsMilli` es la suma de sus máximos. */
  rubric: AssignmentCriterion[] | null;
  links: { title: string; url: string }[];
  createdBy: string;
  createdAt: Date;
}

/** Visible para los alumnos: publicada, o programada cuya hora ya llegó (sin trabajo programado). */
export function isVisible(a: Pick<Assignment, "publication" | "publishAt">, now: Date): boolean {
  if (a.publication === "published") return true;
  return a.publication === "scheduled" && a.publishAt !== null && a.publishAt.getTime() <= now.getTime();
}

/** Solo presencial: no se entrega en línea (se evalúa en clase). */
export const isInPersonOnly = (a: Pick<Assignment, "submissionModes">) =>
  a.submissionModes.length === 1 && a.submissionModes[0] === "in_person";

const fail = (message: string): never => {
  throw new InvalidAssignmentError(message);
};

/**
 * Validaciones del creador (beta app.js:1870-1913). La fecha límite debe ser futura al crear y, al editar, solo si cambió.
 */
export function assertValidAssignment(a: Assignment, now: Date, previous: Pick<Assignment, "dueAt"> | null): void {
  if (!a.title.trim()) fail("Escribe el título de la actividad.");
  const dueChanged = !previous || previous.dueAt.getTime() !== a.dueAt.getTime();
  if (dueChanged && a.dueAt.getTime() <= now.getTime()) fail("La fecha límite ya pasó. Elige una fecha futura.");
  if (a.availableFrom.getTime() > a.dueAt.getTime()) fail("«Disponible desde» debe ser anterior a la fecha límite.");
  if (a.closesAt && a.closesAt.getTime() < a.dueAt.getTime()) {
    fail("El cierre definitivo no puede ser anterior a la fecha límite.");
  }
  if (a.publication === "scheduled") {
    if (!a.publishAt) fail("Indica cuándo se publicará la actividad.");
    else if (a.publishAt.getTime() <= now.getTime()) fail("La publicación programada debe ser en el futuro.");
  }
  if (a.submissionModes.length === 0) fail("Elige al menos una forma de entrega.");
  const isQuiz = a.evaluation === "quiz";
  if (isQuiz !== a.submissionModes.includes("quiz") || (isQuiz && a.submissionModes.length !== 1)) {
    fail("Un examen en línea se presenta solo en línea y no se combina con otras formas de entrega.");
  }
  if (a.recipients.mode === "students" && a.recipients.studentIds.length === 0) {
    fail("Elige al menos un alumno destinatario.");
  }
  if (!Number.isInteger(a.maxAttempts) || a.maxAttempts < 0 || a.maxAttempts > 10) {
    fail("Los intentos deben ser de 0 (ilimitados) a 10.");
  }
  if (a.latePolicy === "penalize" && (a.latePenaltyPct < 1 || a.latePenaltyPct > 100)) {
    fail("La penalización debe estar entre 1 y 100 %.");
  }
  if (a.evaluation === "rubric") {
    const criteria = a.rubric ?? [];
    if (criteria.length === 0) fail("La rúbrica necesita al menos un criterio.");
    if (criteria.some((c) => !c.name.trim())) fail("Todos los criterios de la rúbrica necesitan nombre.");
    if (criteria.some((c) => c.maxMilli <= 0)) fail("El máximo de cada criterio debe ser mayor que 0.");
    if (criteria.reduce((s, c) => s + c.maxMilli, 0) !== a.maxPointsMilli) {
      fail("El puntaje máximo debe ser la suma de los criterios.");
    }
  }
  if (a.maxPointsMilli <= 0 || a.maxPointsMilli > 1_000_000) fail("Los puntos máximos deben estar entre 0.001 y 1000.");
}

/** Un alumno es destinatario si está inscrito en la clase y, con modo «alumnos», además está en la lista. */
export function isRecipient(a: Pick<Assignment, "recipients">, studentId: string, enrolled: boolean): boolean {
  if (!enrolled) return false;
  return a.recipients.mode === "group" || a.recipients.studentIds.includes(studentId);
}
