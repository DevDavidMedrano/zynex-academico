import type { CatalogItem, CatalogKind, Course } from "../../domain/course";

export interface CatalogRepository {
  list(kind: CatalogKind, institutionId: string): Promise<(CatalogItem & { coursesCount: number })[]>;
  findById(kind: CatalogKind, institutionId: string, id: string): Promise<CatalogItem | null>;
  insert(kind: CatalogKind, item: CatalogItem): Promise<void>;
  rename(kind: CatalogKind, item: CatalogItem): Promise<void>;
  delete(kind: CatalogKind, institutionId: string, id: string): Promise<void>;
}

export interface CourseView {
  id: string;
  subject: { id: string; name: string };
  group: { id: string; name: string };
  teacher: { id: string; fullName: string; username: string };
  studentsCount: number;
}

export interface CourseFilter {
  teacherId?: string;
  studentId?: string;
  courseIds?: readonly string[];
}

export interface CourseRepository {
  listViews(institutionId: string, filter: CourseFilter): Promise<CourseView[]>;
  findById(institutionId: string, id: string): Promise<Course | null>;
  listAll(institutionId: string): Promise<Course[]>;
  insert(course: Course): Promise<void>;
  updateTeacher(institutionId: string, courseId: string, teacherId: string): Promise<void>;
  delete(institutionId: string, courseId: string): Promise<void>;
  countEnrollments(institutionId: string, courseId: string): Promise<number>;
  listEnrolledStudentIds(institutionId: string, courseId: string): Promise<string[]>;
  isEnrolled(institutionId: string, courseId: string, studentId: string): Promise<boolean>;
  /** Inscripciones existentes de varias clases, como claves `courseId|studentId`. */
  listEnrollmentKeys(institutionId: string, courseIds: readonly string[]): Promise<Set<string>>;
  /** Inserta las inscripciones que no existan; devuelve cuántas se crearon. */
  enroll(institutionId: string, courseId: string, studentIds: readonly string[]): Promise<number>;
  unenroll(institutionId: string, courseId: string, studentId: string): Promise<boolean>;
}
