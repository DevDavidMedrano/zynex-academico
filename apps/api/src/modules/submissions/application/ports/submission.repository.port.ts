import type { Submission, SubmissionContent, SubmissionStatus, SubmissionVersion } from "../../domain/submission";

export interface SubmissionRepository {
  findById(institutionId: string, id: string): Promise<Submission | null>;
  findOne(institutionId: string, assignmentId: string, studentId: string): Promise<Submission | null>;
  /** Entregas de varias actividades (de un alumno o de todos). Incluye versiones. */
  list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }): Promise<Submission[]>;
  insert(submission: Submission): Promise<void>;
  /**
   * Obtiene la entrega del alumno bloqueando su fila hasta el fin de la transacción (la crea vacía si no existe).
   * Serializa envíos simultáneos del mismo alumno: el segundo ve la versión del primero.
   */
  lockOrCreate(institutionId: string, assignmentId: string, studentId: string, newId: string): Promise<Submission>;
  saveDraft(institutionId: string, id: string, draft: SubmissionContent | null): Promise<void>;
  setStatus(institutionId: string, id: string, status: SubmissionStatus): Promise<void>;
  setRevision(institutionId: string, id: string, revision: Submission["revision"]): Promise<void>;
  addVersion(
    institutionId: string,
    submissionId: string,
    versionId: string,
    version: SubmissionVersion,
    idempotencyKey: string | null,
  ): Promise<void>;
  findVersionByIdempotencyKey(submissionId: string, key: string): Promise<SubmissionVersion | null>;
  /** Siguiente número de la secuencia de folios de la escuela para ese año (atómico). */
  nextReceiptSequence(institutionId: string, year: number): Promise<number>;
  stats(
    institutionId: string,
    assignmentIds: readonly string[],
  ): Promise<Map<string, { submitted: number; exempt: number }>>;
  hasAny(institutionId: string, assignmentId: string): Promise<boolean>;
  /** Alumnos con al menos una versión enviada en la actividad. */
  studentsWithVersions(institutionId: string, assignmentId: string): Promise<string[]>;
}
