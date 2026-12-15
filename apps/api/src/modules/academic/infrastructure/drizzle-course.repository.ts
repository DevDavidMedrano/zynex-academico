import { and, asc, count, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { courses, enrollments, groups, subjects, users } from "../../../infrastructure/db/schema";
import type { CourseFilter, CourseRepository, CourseView } from "../application/ports/academic.repository.port";
import type { Course } from "../domain/course";

export class DrizzleCourseRepository implements CourseRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async listViews(institutionId: string, filter: CourseFilter): Promise<CourseView[]> {
    const conditions: SQL[] = [eq(courses.institutionId, institutionId)];
    if (filter.teacherId) conditions.push(eq(courses.teacherId, filter.teacherId));
    if (filter.courseIds) conditions.push(inArray(courses.id, filter.courseIds.length ? [...filter.courseIds] : [""]));
    if (filter.studentId) {
      conditions.push(
        inArray(
          courses.id,
          this.db
            .select({ id: enrollments.courseId })
            .from(enrollments)
            .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.studentId, filter.studentId))),
        ),
      );
    }
    const studentsCount = sql<number>`(select count(*)::int from ${enrollments} where ${enrollments.courseId} = ${courses.id})`;
    const rows = await this.db
      .select({
        id: courses.id,
        subjectId: subjects.id,
        subjectName: subjects.name,
        groupId: groups.id,
        groupName: groups.name,
        teacherId: users.id,
        teacherName: users.name,
        // Lectura directa de la tabla de identidad (id, nombre, matrícula) para evitar N+1; permitida y documentada.
        teacherUsername: users.displayUsername,
        studentsCount,
      })
      .from(courses)
      .innerJoin(subjects, eq(subjects.id, courses.subjectId))
      .innerJoin(groups, eq(groups.id, courses.groupId))
      .innerJoin(users, eq(users.id, courses.teacherId))
      .where(and(...conditions))
      .orderBy(asc(subjects.name), asc(groups.name));
    return rows.map((r) => ({
      id: r.id,
      subject: { id: r.subjectId, name: r.subjectName },
      group: { id: r.groupId, name: r.groupName },
      teacher: { id: r.teacherId, fullName: r.teacherName, username: r.teacherUsername ?? "" },
      studentsCount: Number(r.studentsCount),
    }));
  }

  async findById(institutionId: string, id: string): Promise<Course | null> {
    const [row] = await this.db
      .select({
        id: courses.id,
        institutionId: courses.institutionId,
        subjectId: courses.subjectId,
        groupId: courses.groupId,
        teacherId: courses.teacherId,
      })
      .from(courses)
      .where(and(eq(courses.institutionId, institutionId), eq(courses.id, id)));
    return row ?? null;
  }

  async listAll(institutionId: string): Promise<Course[]> {
    return this.db
      .select({
        id: courses.id,
        institutionId: courses.institutionId,
        subjectId: courses.subjectId,
        groupId: courses.groupId,
        teacherId: courses.teacherId,
      })
      .from(courses)
      .where(eq(courses.institutionId, institutionId));
  }

  async insert(course: Course) {
    await this.db.insert(courses).values(course);
  }

  async updateTeacher(institutionId: string, courseId: string, teacherId: string) {
    await this.db
      .update(courses)
      .set({ teacherId })
      .where(and(eq(courses.institutionId, institutionId), eq(courses.id, courseId)));
  }

  async delete(institutionId: string, courseId: string) {
    await this.db.delete(courses).where(and(eq(courses.institutionId, institutionId), eq(courses.id, courseId)));
  }

  async countEnrollments(institutionId: string, courseId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(enrollments)
      .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.courseId, courseId)));
    return row?.n ?? 0;
  }

  async listEnrolledStudentIds(institutionId: string, courseId: string) {
    const rows = await this.db
      .select({ id: enrollments.studentId })
      .from(enrollments)
      .where(and(eq(enrollments.institutionId, institutionId), eq(enrollments.courseId, courseId)));
    return rows.map((r) => r.id);
  }

  async isEnrolled(institutionId: string, courseId: string, studentId: string) {
    const [row] = await this.db
      .select({ id: enrollments.studentId })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.institutionId, institutionId),
          eq(enrollments.courseId, courseId),
          eq(enrollments.studentId, studentId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async listEnrollmentKeys(institutionId: string, courseIds: readonly string[]) {
    if (courseIds.length === 0) return new Set<string>();
    const rows = await this.db
      .select({ courseId: enrollments.courseId, studentId: enrollments.studentId })
      .from(enrollments)
      .where(and(eq(enrollments.institutionId, institutionId), inArray(enrollments.courseId, [...courseIds])));
    return new Set(rows.map((r) => `${r.courseId}|${r.studentId}`));
  }

  async enroll(institutionId: string, courseId: string, studentIds: readonly string[]) {
    if (studentIds.length === 0) return 0;
    const inserted = await this.db
      .insert(enrollments)
      .values(studentIds.map((studentId) => ({ courseId, studentId, institutionId })))
      .onConflictDoNothing()
      .returning({ id: enrollments.studentId });
    return inserted.length;
  }

  async unenroll(institutionId: string, courseId: string, studentId: string) {
    const deleted = await this.db
      .delete(enrollments)
      .where(
        and(
          eq(enrollments.institutionId, institutionId),
          eq(enrollments.courseId, courseId),
          eq(enrollments.studentId, studentId),
        ),
      )
      .returning({ id: enrollments.studentId });
    return deleted.length > 0;
  }
}
