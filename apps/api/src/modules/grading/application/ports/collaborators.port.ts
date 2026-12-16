import type { Actor } from "../../../../shared/kernel/actor";
import type { Assignment } from "../../../assignments";

export interface GradingCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

/** Actividades y su autorización (módulo assignments; acceso ajeno → 404). */
export interface AssignmentReader {
  forTeacher(actor: Actor, assignmentId: string): Promise<{ assignment: Assignment; course: GradingCourse }>;
  listForStudent(actor: Actor): Promise<{ assignment: Assignment; course: GradingCourse }[]>;
  listForCourses(institutionId: string, courseIds: readonly string[]): Promise<Assignment[]>;
  recipientIds(institutionId: string, assignmentId: string): Promise<string[]>;
  isVisible(assignment: Assignment, now: Date): boolean;
}

export interface GradingSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  status: "draft" | "submitted" | "in_review" | "revision_requested" | "graded" | "exempt";
  versions: { number: number; late: boolean; submittedAt: Date }[];
  revision: { dueAt: Date } | null;
}

/** Entregas (módulo submissions): lectura y el estado que cambia al calificar. */
export interface SubmissionPort {
  list(
    institutionId: string,
    filter: { assignmentIds: readonly string[]; studentId?: string },
  ): Promise<GradingSubmission[]>;
  setStatus(institutionId: string, submissionId: string, status: "in_review" | "graded"): Promise<void>;
}

export interface CoursePort {
  courses(
    institutionId: string,
    filter: { teacherId?: string; courseIds?: readonly string[] },
  ): Promise<GradingCourse[]>;
  enrolledStudentIds(institutionId: string, courseId: string): Promise<string[]>;
}

export interface PeopleDirectory {
  names(institutionId: string, ids: readonly string[]): Promise<Map<string, { fullName: string; username: string }>>;
}

/** Escala y umbrales de la escuela (módulo institutions). */
export interface GradingSettings {
  get(actor: Actor): Promise<{ gradeScale: number; passingGrade: number; riskThreshold: number; decimals: number }>;
}
