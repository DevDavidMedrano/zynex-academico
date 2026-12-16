import { and, asc, eq, gte, inArray, lte, type SQL, sql } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { attendanceRecords } from "../../../infrastructure/db/schema";
import type { AttendanceRepository, AttendanceRow } from "../application/ports/attendance.port";
import type { AttendanceStatus } from "../domain/attendance";

export class DrizzleAttendanceRepository implements AttendanceRepository {
  constructor(private readonly ctx: DbContext) {}

  async list(
    institutionId: string,
    filter: { courseIds: readonly string[]; studentId?: string; from?: string | null; to?: string | null },
  ): Promise<AttendanceRow[]> {
    if (filter.courseIds.length === 0) return [];
    const conditions: SQL[] = [
      eq(attendanceRecords.institutionId, institutionId),
      inArray(attendanceRecords.courseId, [...filter.courseIds]),
    ];
    if (filter.studentId) conditions.push(eq(attendanceRecords.studentId, filter.studentId));
    if (filter.from) conditions.push(gte(attendanceRecords.date, filter.from));
    if (filter.to) conditions.push(lte(attendanceRecords.date, filter.to));
    const rows = await this.ctx
      .executor()
      .select({
        courseId: attendanceRecords.courseId,
        date: attendanceRecords.date,
        studentId: attendanceRecords.studentId,
        status: attendanceRecords.status,
      })
      .from(attendanceRecords)
      .where(and(...conditions))
      .orderBy(asc(attendanceRecords.date));
    return rows.map((r) => ({ ...r, status: r.status as AttendanceStatus }));
  }

  async saveDay(
    institutionId: string,
    courseId: string,
    date: string,
    rows: readonly { studentId: string; status: AttendanceStatus }[],
    recordedBy: string,
  ) {
    if (rows.length === 0) return;
    await this.ctx
      .executor()
      .insert(attendanceRecords)
      .values(
        rows.map((r) => ({ institutionId, courseId, date, studentId: r.studentId, status: r.status, recordedBy })),
      )
      .onConflictDoUpdate({
        target: [attendanceRecords.courseId, attendanceRecords.date, attendanceRecords.studentId],
        set: { status: sql`excluded.status`, recordedBy: sql`excluded.recorded_by`, updatedAt: sql`now()` },
      });
  }
}
