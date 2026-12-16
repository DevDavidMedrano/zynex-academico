import { createRoute } from "@hono/zod-openapi";
import { FollowUpQuerySchema, FollowUpReportSchema, TeacherDashboardSchema } from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { csvResponse } from "../../../presentation/http/csv";
import { jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { ExportFollowUpUseCase } from "../application/export-follow-up.use-case";
import type { GetFollowUpReportUseCase } from "../application/get-follow-up-report.use-case";
import type { GetTeacherDashboardUseCase } from "../application/get-teacher-dashboard.use-case";

interface Deps {
  guards: AuthGuards;
  report: GetFollowUpReportUseCase;
  dashboard: GetTeacherDashboardUseCase;
  exportCsv: ExportFollowUpUseCase;
}

const tags = ["Reportes"];

export function createReportsRoutes(d: Deps) {
  const teacher = d.guards.requireRoles("teacher");
  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/reports/follow-up",
        tags,
        summary: "Seguimiento por alumno (promedio, asistencia, entregas y motivos)",
        middleware: [teacher] as const,
        request: { query: FollowUpQuerySchema },
        responses: { 200: jsonResponse(FollowUpReportSchema, "Reporte") },
      }),
      async (c) => c.json(await d.report.execute(c.get("actor"), c.req.valid("query")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/reports/follow-up.csv",
        tags,
        summary: "Seguimiento en CSV",
        middleware: [teacher] as const,
        request: { query: FollowUpQuerySchema },
        responses: {
          200: { description: "CSV (UTF-8 con BOM)", content: { "text/csv": { schema: { type: "string" } } } },
        },
      }),
      async (c) => csvResponse(await d.exportCsv.execute(c.get("actor"), c.req.valid("query"))),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/reports/dashboard",
        tags,
        summary: "Indicadores del Inicio del docente",
        middleware: [teacher] as const,
        responses: { 200: jsonResponse(TeacherDashboardSchema, "Indicadores") },
      }),
      async (c) => c.json(await d.dashboard.execute(c.get("actor")), 200),
    );
}
