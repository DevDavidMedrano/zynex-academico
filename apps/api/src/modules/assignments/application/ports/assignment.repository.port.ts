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
  /** Archivos de apoyo de cada actividad. */
  fileIds(institutionId: string, assignmentIds: readonly string[]): Promise<Map<string, string[]>>;
}
