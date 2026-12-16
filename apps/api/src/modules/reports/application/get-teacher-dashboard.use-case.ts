import { type Actor, assertRole } from "../../../shared/kernel/actor";
import type { GetFollowUpReportUseCase } from "./get-follow-up-report.use-case";
import type { ReportsCollaborators } from "./ports/reports.port";

/** KPIs del Inicio del docente (periodo actual, misma regla que Reportes): en seguimiento, no entregadas, correcciones. */
export class GetTeacherDashboardUseCase {
  constructor(
    private readonly c: ReportsCollaborators,
    private readonly report: GetFollowUpReportUseCase,
  ) {}

  async execute(actor: Actor) {
    assertRole(actor, "teacher");
    const report = await this.report.execute(actor, { onlyAtRisk: false });
    const courses = await this.c.courses(actor.institutionId, { teacherId: actor.userId });
    const work = await this.c.workStatus(
      actor.institutionId,
      courses.map((c) => c.id),
    );
    return {
      atRisk: report.kpis.atRisk,
      missingWork: report.rows.reduce((s, r) => s + r.missing, 0),
      openRevisions: work.openRevisions,
    };
  }
}
