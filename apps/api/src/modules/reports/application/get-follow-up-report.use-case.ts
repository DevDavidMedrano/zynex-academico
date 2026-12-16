import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { summarize } from "../../attendance";
import { deliveryRate, followUpReasons, MISSING_WORK_THRESHOLD } from "../domain/follow-up";
import type { ReportsCollaborators } from "./ports/reports.port";

const mean = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/**
 * Reporte de seguimiento del docente (beta app.js:1255-1286): por alumno y clase, final del periodo, asistencia del
 * periodo, % de entregas, no entregadas y motivos (misma regla que el Inicio).
 */
export class GetFollowUpReportUseCase {
  constructor(private readonly c: ReportsCollaborators) {}

  async execute(actor: Actor, filter: { courseId?: string; termId?: string; onlyAtRisk: boolean }) {
    assertRole(actor, "teacher");
    const courses = (await this.c.courses(actor.institutionId, { teacherId: actor.userId })).filter(
      (c) => !filter.courseId || c.id === filter.courseId,
    );
    const [settings, range] = await Promise.all([this.c.settings(actor), this.c.termRange(actor, filter.termId)]);
    const ids = courses.map((c) => c.id);
    const [attendance, work] = await Promise.all([
      this.c.attendance(actor.institutionId, { courseIds: ids, from: range.from, to: range.to }),
      this.c.workStatus(actor.institutionId, ids),
    ]);
    const thresholds = { risk: settings.riskThreshold, attendance: settings.attendanceThreshold };
    const books = await Promise.all(courses.map((course) => this.c.gradebook(actor, course.id, range.termId)));
    const rows = [];
    for (const [i, course] of courses.entries()) {
      const book = books[i];
      if (!book) continue;
      for (const s of book.students) {
        const att = summarize(
          attendance.filter((r) => r.courseId === course.id && r.studentId === s.id).map((r) => r.status),
        );
        const missing = s.cells.filter((c) => c.mark === "NE").length;
        const reasons = followUpReasons({ final: s.final, attendance: att.percentage, missing }, thresholds);
        rows.push({
          course: { id: course.id, subject: course.subject, group: course.group },
          student: { id: s.id, fullName: s.fullName, username: s.username },
          final: s.final,
          attendance: att.percentage,
          delivery: deliveryRate(s.cells),
          missing,
          pending: work.pendingByStudent.get(`${course.id}|${s.id}`) ?? 0,
          reasons,
        });
      }
    }
    const visible = filter.onlyAtRisk ? rows.filter((r) => r.reasons.length > 0) : rows;
    return {
      thresholds: { ...thresholds, missingWork: MISSING_WORK_THRESHOLD },
      kpis: {
        average: mean(rows.map((r) => r.final)),
        attendance: mean(rows.map((r) => r.attendance)),
        delivery: mean(rows.map((r) => r.delivery)),
        atRisk: rows.filter((r) => r.reasons.length > 0).length,
      },
      rows: visible,
    };
  }
}
