import type { Weighting } from "../../domain/final-grade";
import type { Grade } from "../../domain/grade";

export interface GradeRepository {
  findOne(institutionId: string, assignmentId: string, studentId: string): Promise<Grade | null>;
  findByIds(institutionId: string, ids: readonly string[]): Promise<Grade[]>;
  list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }): Promise<Grade[]>;
  /** Inserta o reemplaza la nota del alumno en la actividad (una por par). */
  /** Devuelve el id real (en una carrera con otra petición, el de la fila existente). */
  save(grade: Grade): Promise<string>;
  setPublished(institutionId: string, ids: readonly string[], publishedAt: Date): Promise<void>;
  hasAny(institutionId: string, assignmentId: string): Promise<boolean>;
}

export interface WeightingRepository {
  get(institutionId: string, courseId: string): Promise<Weighting | null>;
  save(institutionId: string, courseId: string, weighting: Weighting, updatedBy: string): Promise<void>;
}

export interface RubricTemplateRecord {
  id: string;
  name: string;
  criteria: { name: string; description: string; maxMilli: number }[];
}

export interface RubricTemplateRepository {
  list(institutionId: string): Promise<RubricTemplateRecord[]>;
  insert(institutionId: string, template: RubricTemplateRecord, createdBy: string): Promise<void>;
}
