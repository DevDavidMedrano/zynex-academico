import { createRoute, z } from "@hono/zod-openapi";
import {
  GradeBodySchema,
  GradebookQuerySchema,
  GradebookSchema,
  GradeLookupQuerySchema,
  GradeLookupSchema,
  GradeSchema,
  InboxQuerySchema,
  InboxSchema,
  MyGradesSchema,
  PublishGradesBodySchema,
  PublishResultSchema,
  RubricTemplateBodySchema,
  RubricTemplateSchema,
  WeightingBodySchema,
  WeightingSchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { csvResponse } from "../../../presentation/http/csv";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { ExportGradebookUseCase } from "../application/export-gradebook.use-case";
import type { GetGradeUseCase } from "../application/get-grade.use-case";
import type { GetGradebookUseCase } from "../application/get-gradebook.use-case";
import type { GetMyGradesUseCase } from "../application/get-my-grades.use-case";
import type { ListInboxUseCase } from "../application/list-inbox.use-case";
import type { ListRubricTemplatesUseCase } from "../application/list-rubric-templates.use-case";
import type { PublishGradesUseCase } from "../application/publish-grades.use-case";
import type { SaveGradeUseCase } from "../application/save-grade.use-case";
import type { SaveRubricTemplateUseCase } from "../application/save-rubric-template.use-case";
import type { UpdateWeightingUseCase } from "../application/update-weighting.use-case";

interface Deps {
  guards: AuthGuards;
  getGrade: GetGradeUseCase;
  saveGrade: SaveGradeUseCase;
  publish: PublishGradesUseCase;
  inbox: ListInboxUseCase;
  gradebook: GetGradebookUseCase;
  weighting: UpdateWeightingUseCase;
  myGrades: GetMyGradesUseCase;
  listTemplates: ListRubricTemplatesUseCase;
  saveTemplate: SaveRubricTemplateUseCase;
  exportGradebook: ExportGradebookUseCase;
}

const tags = ["Calificaciones"];

export function createGradingRoutes(d: Deps) {
  const teacher = d.guards.requireRoles("teacher");
  const student = d.guards.requireRoles("student");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/grades",
        tags,
        summary: "Nota de un alumno en una actividad (docente)",
        middleware: [teacher] as const,
        request: { query: GradeLookupQuerySchema },
        responses: { 200: jsonResponse(GradeLookupSchema, "Nota o null") },
      }),
      async (c) => {
        const { assignmentId, studentId } = c.req.valid("query");
        return c.json(await d.getGrade.execute(c.get("actor"), assignmentId, studentId), 200);
      },
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/grades",
        tags,
        summary: "Calificar (borrador o publicar); también registro manual sin entrega",
        middleware: [teacher] as const,
        request: { body: jsonBody(GradeBodySchema) },
        responses: { 200: jsonResponse(GradeSchema, "Nota guardada") },
      }),
      async (c) => c.json(await d.saveGrade.execute(c.get("actor"), c.req.valid("json")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/grades/publish",
        tags,
        summary: "Publicar notas en lote",
        middleware: [teacher] as const,
        request: { body: jsonBody(PublishGradesBodySchema) },
        responses: { 200: jsonResponse(PublishResultSchema, "Notas publicadas") },
      }),
      async (c) => c.json(await d.publish.execute(c.get("actor"), c.req.valid("json").gradeIds), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/grading/inbox",
        tags,
        summary: "Bandeja «Evaluaciones» del docente",
        middleware: [teacher] as const,
        request: { query: InboxQuerySchema },
        responses: { 200: jsonResponse(InboxSchema, "Entregas") },
      }),
      async (c) => c.json(await d.inbox.execute(c.get("actor"), c.req.valid("query")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/courses/{id}/gradebook",
        tags,
        summary: "Concentrado de la clase (docente)",
        middleware: [teacher] as const,
        request: { params: IdParams, query: GradebookQuerySchema },
        responses: { 200: jsonResponse(GradebookSchema, "Concentrado") },
      }),
      async (c) =>
        c.json(await d.gradebook.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("query").termId), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/courses/{id}/gradebook.csv",
        tags,
        summary: "Concentrado en CSV",
        middleware: [teacher] as const,
        request: { params: IdParams, query: GradebookQuerySchema },
        responses: {
          200: { description: "CSV (UTF-8 con BOM)", content: { "text/csv": { schema: { type: "string" } } } },
        },
      }),
      async (c) =>
        csvResponse(
          await d.exportGradebook.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("query").termId),
        ),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/courses/{id}/weighting",
        tags,
        summary: "Ponderación de la clase (suma 100)",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(WeightingBodySchema) },
        responses: { 200: jsonResponse(WeightingSchema, "Ponderación") },
      }),
      async (c) => c.json(await d.weighting.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/my/grades",
        tags,
        summary: "Calificaciones publicadas del alumno",
        middleware: [student] as const,
        request: { query: GradebookQuerySchema },
        responses: { 200: jsonResponse(MyGradesSchema, "Calificaciones") },
      }),
      async (c) => c.json(await d.myGrades.execute(c.get("actor"), c.req.valid("query").termId), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/rubric-templates",
        tags,
        middleware: [teacher] as const,
        responses: { 200: jsonResponse(z.array(RubricTemplateSchema), "Plantillas") },
      }),
      async (c) => c.json(await d.listTemplates.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/rubric-templates",
        tags,
        middleware: [teacher] as const,
        request: { body: jsonBody(RubricTemplateBodySchema) },
        responses: { 201: jsonResponse(RubricTemplateSchema, "Plantilla guardada") },
      }),
      async (c) => c.json(await d.saveTemplate.execute(c.get("actor"), c.req.valid("json")), 201),
    );
}
