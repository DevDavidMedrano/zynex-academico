import type { Actor } from "../../../../shared/kernel/actor";
import type { StudentAssignmentView } from "../../../assignments";
import type { PolicyAssignment } from "../../domain/submission-policy";

export interface FileInfo {
  id: string;
  name: string;
  sizeBytes: number;
  contentType: string;
}

export interface SubmissionFiles {
  assertOwnReadyFiles(actor: Actor, ids: readonly string[]): Promise<FileInfo[]>;
  infoByIds(institutionId: string, ids: readonly string[]): Promise<Map<string, FileInfo>>;
  downloadUrl(institutionId: string, fileId: string): Promise<{ url: string; expiresAt: string }>;
}

export interface StudentDirectory {
  names(institutionId: string, ids: readonly string[]): Promise<Map<string, { fullName: string; username: string }>>;
}

/** Máximo de archivos por entrega (configuración de la escuela). */
export interface SubmissionLimits {
  maxFiles(actor: Actor): Promise<number>;
}

/** Lo que entregas necesita de una actividad (las reglas de entrega más identidad y título). */
export interface GateAssignment extends PolicyAssignment {
  id: string;
  title: string;
  maxPointsMilli: number;
  kind: "homework" | "practice" | "project" | "exam" | "participation";
  courseId: string;
}
export interface GateCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

/** Nota de un alumno vista desde entregas (la calcula el módulo de calificación en la escala de la escuela). */
export interface GradeView {
  assignmentId: string;
  studentId: string;
  gradeId: string;
  value: number;
  published: boolean;
  gradedVersion: number | null;
  /** Hay una versión posterior a la calificada: sigue contando, pero debe recalificarse. */
  stale: boolean;
  exempt: boolean;
  qualitativeLevel: "excellent" | "good" | "sufficient" | "insufficient" | null;
  penaltyPct: number;
  feedback: string;
  rubricScores: Record<string, number | null> | null;
  needsReview: boolean;
}

export interface GradeLookup {
  views(actor: Actor, maxByAssignment: ReadonlyMap<string, number>, studentId?: string): Promise<GradeView[]>;
}

/** Autorización y lectura de actividades (lo implementa el módulo de actividades; acceso ajeno → 404). */
export interface AssignmentGate {
  forTeacher(actor: Actor, assignmentId: string): Promise<{ assignment: GateAssignment; course: GateCourse }>;
  forStudent(
    actor: Actor,
    assignmentId: string,
  ): Promise<{ assignment: GateAssignment; course: GateCourse; view: StudentAssignmentView }>;
  listForStudent(actor: Actor, courseId?: string): Promise<{ assignment: GateAssignment; course: GateCourse }[]>;
  recipientIds(institutionId: string, assignmentId: string): Promise<string[]>;
}
