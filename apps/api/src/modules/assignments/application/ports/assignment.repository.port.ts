import type { Assignment, Publication } from "../../domain/assignment";

export interface AssignmentFilter {
  courseIds: readonly string[];
  publication?: Publication;
}

export interface AssignmentRepository {
  insert(assignment: Assignment, fileIds: readonly string[]): Promise<void>;
  update(assignment: Assignment, fileIds: readonly string[]): Promise<void>;
  findById(institutionId: string, id: string): Promise<Assignment | null>;
  list(institutionId: string, filter: AssignmentFilter): Promise<Assignment[]>;
  delete(institutionId: string, id: string): Promise<void>;
  /** Visibles para alumnos y aún no anunciadas (de cualquier escuela; trabajo programado). */
  findToAnnounce(now: Date, limit: number): Promise<{ id: string; institutionId: string }[]>;
  markAnnounced(institutionId: string, id: string, at: Date): Promise<void>;
  /** Visibles con fecha límite dentro de (now, until] sin recordatorio enviado (de cualquier escuela). */
  findDueSoon(now: Date, until: Date, limit: number): Promise<{ id: string; institutionId: string }[]>;
  markReminded(institutionId: string, id: string, at: Date): Promise<void>;
  /** Archivos de apoyo de cada actividad. */
  fileIds(institutionId: string, assignmentIds: readonly string[]): Promise<Map<string, string[]>>;
}
