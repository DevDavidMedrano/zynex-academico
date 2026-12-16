import type { Actor } from "../../../../shared/kernel/actor";

export interface ReportCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

/** Concentrado de una clase (lo calcula el módulo de calificación con la misma regla del final ponderado). */
export interface ReportGradebook {
  students: {
    id: string;
    fullName: string;
    username: string;
    final: number | null;
    cells: { value: number | null; draft: boolean; mark: "EX" | "SC" | "NE" | "PENDING" | null }[];
  }[];
}

export interface ReportsCollaborators {
  courses(
    institutionId: string,
    filter: { teacherId?: string; courseIds?: readonly string[] },
  ): Promise<ReportCourse[]>;
  gradebook(actor: Actor, courseId: string, termId?: string): Promise<ReportGradebook>;
  attendance(
    institutionId: string,
    filter: { courseIds: readonly string[]; from: string | null; to: string | null },
  ): Promise<{ courseId: string; studentId: string; status: "present" | "late" | "absent" | "excused" }[]>;
  termRange(
    actor: Actor,
    termId?: string,
  ): Promise<{ termId: string | undefined; from: string | null; to: string | null }>;
  settings(actor: Actor): Promise<{ riskThreshold: number; attendanceThreshold: number; decimals: number }>;
  /** Entregas «en corrección» y «pendientes/en corrección» por alumno en esas clases. */
  workStatus(
    institutionId: string,
    courseIds: readonly string[],
  ): Promise<{ openRevisions: number; pendingByStudent: Map<string, number> }>;
}
