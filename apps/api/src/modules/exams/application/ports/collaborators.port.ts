import type { Actor } from "../../../../shared/kernel/actor";
import type { Assignment, AssignmentDto, AssignmentInput, StudentAssignmentView } from "../../../assignments";

export interface ExamCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

/** Actividades (módulo assignments): autorización y la actividad de tipo examen en línea. */
export interface ExamAssignments {
  forTeacher(actor: Actor, id: string): Promise<{ assignment: Assignment; course: ExamCourse }>;
  forStudent(
    actor: Actor,
    id: string,
  ): Promise<{ assignment: Assignment; course: ExamCourse; view: StudentAssignmentView }>;
  listForStudent(actor: Actor): Promise<{ assignment: Assignment; course: ExamCourse }[]>;
  listForCourses(institutionId: string, courseIds: readonly string[]): Promise<Assignment[]>;
  recipientIds(institutionId: string, assignmentId: string): Promise<string[]>;
  isVisible(assignment: Assignment, now: Date): boolean;
  saveQuiz(actor: Actor, input: AssignmentInput, id?: string): Promise<AssignmentDto>;
  teacherDto(actor: Actor, id: string): Promise<AssignmentDto>;
  deleteQuiz(actor: Actor, id: string): Promise<void>;
  /** Actividad por id sin autorización (solo para el trabajo programado, que no tiene sesión). */
  findForJob(institutionId: string, id: string): Promise<Assignment | null>;
}

export interface ExamSubmission {
  assignmentId: string;
  studentId: string;
  status: string;
  versions: { number: number; receiptNumber: string; late: boolean; submittedAt: Date }[];
}

/** Entregas (módulo submissions): versión con folio de cada intento enviado. */
export interface ExamSubmissions {
  list(
    institutionId: string,
    filter: { assignmentIds: readonly string[]; studentId?: string },
  ): Promise<ExamSubmission[]>;
  recordQuizVersion(
    institutionId: string,
    input: { assignmentId: string; studentId: string; attemptId: string; late: boolean; submittedAt: Date },
  ): Promise<{ versionNumber: number; receiptNumber: string }>;
}

export interface ExamGradeView {
  assignmentId: string;
  studentId: string;
  value: number;
  published: boolean;
  penaltyPct: number;
  feedback: string;
}

/** Calificación (módulo grading). */
export interface ExamGrades {
  saveQuizGrade(
    institutionId: string,
    actor: { userId: string },
    input: {
      assignmentId: string;
      studentId: string;
      pointsMilli: number;
      gradedVersion: number;
      late: boolean;
      latePolicy: "allow" | "block" | "penalize";
      latePenaltyPct: number;
      pending: boolean;
      publish: boolean;
      title: string;
      feedback?: string;
      privateNote?: string;
    },
    at: Date,
  ): Promise<void>;
  /** Notas vigentes (sin pendientes) con su valor en la escala de la escuela. */
  views(actor: Actor, maxByAssignment: ReadonlyMap<string, number>, studentId?: string): Promise<ExamGradeView[]>;
  /** Nota del docente (incluye borradores y observación privada) para la revisión. */
  teacherGrade(
    institutionId: string,
    assignmentId: string,
    studentId: string,
  ): Promise<{ feedback: string; privateNote: string; published: boolean; pending: boolean; gradedBy: string } | null>;
  scale(actor: Actor): Promise<number>;
  decimals(actor: Actor): Promise<number>;
}

export interface ExamCourses {
  courses(institutionId: string, filter: { teacherId?: string; courseIds?: readonly string[] }): Promise<ExamCourse[]>;
}

export interface ExamPeople {
  names(institutionId: string, ids: readonly string[]): Promise<Map<string, { fullName: string; username: string }>>;
}
