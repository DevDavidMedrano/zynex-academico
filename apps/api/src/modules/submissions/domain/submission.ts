export type SubmissionStatus = "draft" | "submitted" | "in_review" | "revision_requested" | "graded" | "exempt";

export interface SubmissionContent {
  text: string;
  links: string[];
  comment: string;
  fileIds: string[];
}

export interface SubmissionVersion extends SubmissionContent {
  number: number;
  receiptNumber: string;
  late: boolean;
  submittedAt: Date;
  submittedBy: string;
}

export interface RevisionRequest {
  instructions: string;
  dueAt: Date;
  requestedAt: Date;
  requestedBy: string;
}

/** Entrega de un alumno para una actividad: borrador, versiones enviadas (con folio) y corrección solicitada. */
export interface Submission {
  id: string;
  institutionId: string;
  assignmentId: string;
  studentId: string;
  status: SubmissionStatus;
  draft: SubmissionContent | null;
  versions: SubmissionVersion[];
  revision: RevisionRequest | null;
}

/** Folio de una versión: `ZX-AAAA-NNNNNN`, secuencia por institución y año. */
export const formatReceiptNumber = (year: number, sequence: number) =>
  `ZX-${year}-${String(sequence).padStart(6, "0")}`;

export const lastVersion = (s: Pick<Submission, "versions"> | null) => s?.versions.at(-1) ?? null;

/** Nueva versión enviada: se agrega al final (las anteriores se conservan), se descarta el borrador y queda «entregada». */
export function withNewVersion(s: Submission, version: Omit<SubmissionVersion, "number">): Submission {
  return {
    ...s,
    status: "submitted",
    draft: null,
    versions: [...s.versions, { ...version, number: s.versions.length + 1 }],
  };
}

/** Quitar el exento: vuelve a «entregada» si tiene versiones o a «borrador» si no (beta app.js:1617-1626). */
export function withoutExemption(s: Submission): Submission {
  return s.status === "exempt" ? { ...s, status: s.versions.length > 0 ? "submitted" : "draft" } : s;
}

/** Hay algo enviado (no solo borrador o exento): protege la edición de puntos y evaluación de la actividad. */
export const hasSentVersions = (s: Pick<Submission, "versions">) => s.versions.length > 0;

/**
 * Estado de la entrega después de calificarla: «calificada» si la nota se publicó, «en revisión» si quedó en borrador.
 * Sin versiones (registro manual), exenta o en corrección, el estado no cambia (null).
 */
export function statusAfterGrading(
  s: { status: SubmissionStatus; versions: readonly unknown[] } | null,
  published: boolean,
): "graded" | "in_review" | null {
  if (!s || s.versions.length === 0 || s.status === "exempt" || s.status === "revision_requested") return null;
  return published ? "graded" : "in_review";
}
