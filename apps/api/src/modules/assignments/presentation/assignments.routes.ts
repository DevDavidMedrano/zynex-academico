import { createRoute, z } from "@hono/zod-openapi";
import {
  AssignmentBodySchema,
  AssignmentSchema,
  DownloadUrlSchema,
  ListAssignmentsQuerySchema,
  TeacherAssignmentSummarySchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { DeleteAssignmentUseCase } from "../application/delete-assignment.use-case";
import type { GetResourceDownloadUseCase } from "../application/get-resource-download.use-case";
import type { GetTeacherAssignmentUseCase } from "../application/get-teacher-assignment.use-case";
import type { ListTeacherAssignmentsUseCase } from "../application/list-teacher-assignments.use-case";
import type { SaveAssignmentUseCase } from "../application/save-assignment.use-case";

interface Deps {
  guards: AuthGuards;
  list: ListTeacherAssignmentsUseCase;
  get: GetTeacherAssignmentUseCase;
  save: SaveAssignmentUseCase;
  remove: DeleteAssignmentUseCase;
  download: GetResourceDownloadUseCase;
}

const tags = ["Actividades"];

export function createAssignmentsRoutes(d: Deps) {
  const teacher = d.guards.requireRoles("teacher");
  const teacherOrStudent = d.guards.requireRoles("teacher", "student");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/assignments",
        tags,
        summary: "Actividades de las clases del docente",
        middleware: [teacher] as const,
        request: { query: ListAssignmentsQuerySchema },
        responses: { 200: jsonResponse(z.array(TeacherAssignmentSummarySchema), "Actividades") },
      }),
      async (c) => c.json(await d.list.execute(c.get("actor"), c.req.valid("query")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/assignments",
        tags,
        summary: "Crear actividad",
        middleware: [teacher] as const,
        request: { body: jsonBody(AssignmentBodySchema) },
        responses: { 201: jsonResponse(AssignmentSchema, "Actividad creada") },
      }),
      async (c) => c.json(await d.save.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/assignments/{id}",
        tags,
        summary: "Actividad (docente de la clase)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(AssignmentSchema, "Actividad") },
      }),
      async (c) => c.json(await d.get.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/assignments/{id}",
        tags,
        summary: "Editar actividad",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(AssignmentBodySchema) },
        responses: { 200: jsonResponse(AssignmentSchema, "Actividad actualizada") },
      }),
      async (c) => c.json(await d.save.execute(c.get("actor"), c.req.valid("json"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/assignments/{id}",
        tags,
        summary: "Borrar actividad (solo sin entregas)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 204: { description: "Actividad borrada" } },
      }),
      async (c) => {
        await d.remove.execute(c.get("actor"), c.req.valid("param").id);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/assignments/{id}/files/{fileId}/url",
        tags,
        summary: "URL temporal de descarga de un archivo de apoyo",
        middleware: [teacherOrStudent] as const,
        request: { params: IdParams.extend({ fileId: z.uuid() }) },
        responses: { 200: jsonResponse(DownloadUrlSchema, "URL temporal") },
      }),
      async (c) => {
        const { id, fileId } = c.req.valid("param");
        return c.json(await d.download.execute(c.get("actor"), id, fileId), 200);
      },
    );
}
