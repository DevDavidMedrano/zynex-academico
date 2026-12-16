import type { Actor } from "../../../../shared/kernel/actor";

/** Clase vista desde actividades (la provee el módulo académico). */
export interface CourseRef {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

export interface CourseAccess {
  courses(
    institutionId: string,
    filter: { teacherId?: string; studentId?: string; courseIds?: readonly string[] },
  ): Promise<CourseRef[]>;
  enrolledStudentIds(institutionId: string, courseId: string): Promise<string[]>;
  isEnrolled(institutionId: string, courseId: string, studentId: string): Promise<boolean>;
}

/** Periodos de la escuela (módulo de la institución). */
export interface TermAccess {
  termIds(actor: Actor): Promise<string[]>;
}

export interface FileInfo {
  id: string;
  name: string;
  sizeBytes: number;
  contentType: string;
}

/** Archivos (módulo files). */
export interface AttachmentFiles {
  assertOwnReadyFiles(actor: Actor, ids: readonly string[]): Promise<FileInfo[]>;
  infoByIds(institutionId: string, ids: readonly string[]): Promise<Map<string, FileInfo>>;
  downloadUrl(institutionId: string, fileId: string): Promise<{ url: string; expiresAt: string }>;
}

/** Notas de la actividad (módulo grading): protegen la edición y se recalculan al cambiar la rúbrica. */
export interface GradeHooks {
  hasGrades(institutionId: string, assignmentId: string): Promise<boolean>;
  /** Recalcula las notas con la rúbrica nueva (criterio nuevo → la nota vuelve a borrador). */
  rubricChanged(
    actor: Actor,
    assignmentId: string,
    criteria: readonly { id: string; name: string; description: string; maxMilli: number }[],
  ): Promise<void>;
}

/** Datos de entregas que necesita la lista del docente (módulo submissions). */
export interface SubmissionActivity {
  stats(
    institutionId: string,
    assignmentIds: readonly string[],
  ): Promise<Map<string, { submitted: number; exempt: number }>>;
  /** Cualquier entrega (incluye borradores y exentos): impide borrar la actividad. */
  hasSubmissions(institutionId: string, assignmentId: string): Promise<boolean>;
  /** Versiones enviadas: impiden cambiar clase, puntos o evaluación. */
  hasSentVersions(institutionId: string, assignmentId: string): Promise<boolean>;
  /** Alumnos exentos de la actividad (no reciben recordatorios). */
  exemptStudents(institutionId: string, assignmentId: string): Promise<string[]>;
  /** Alumnos que ya enviaron alguna versión (no se pueden quitar de los destinatarios). */
  studentsWithVersions(institutionId: string, assignmentId: string): Promise<string[]>;
}
