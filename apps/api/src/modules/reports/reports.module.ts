import type { AuthGuards } from "../../presentation/http/auth-guards";
import { ExportFollowUpUseCase } from "./application/export-follow-up.use-case";
import { GetFollowUpReportUseCase } from "./application/get-follow-up-report.use-case";
import { GetTeacherDashboardUseCase } from "./application/get-teacher-dashboard.use-case";
import type { ReportsCollaborators } from "./application/ports/reports.port";
import { createReportsRoutes } from "./presentation/reports.routes";

/** Reportes de seguimiento e indicadores del docente (solo lectura; sin tablas propias). */
export function createReportsModule(m: { guards: AuthGuards; collab: ReportsCollaborators }) {
  const report = new GetFollowUpReportUseCase(m.collab);
  return {
    router: createReportsRoutes({
      guards: m.guards,
      report,
      dashboard: new GetTeacherDashboardUseCase(m.collab, report),
      exportCsv: new ExportFollowUpUseCase(m.collab, report),
    }),
  };
}
