import { createRoute, z } from "@hono/zod-openapi";
import {
  DownloadUrlSchema,
  ExemptionBodySchema,
  ReceiptSchema,
  RevisionBodySchema,
  RosterSchema,
  StudentAssignmentSchema,
  StudentAssignmentSummarySchema,
  SubmissionContentSchema,
  TeacherSubmissionSchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { GetMyAssignmentUseCase } from "../application/get-my-assignment.use-case";
import type { GetRosterUseCase } from "../application/get-roster.use-case";
import type { GetSubmissionFileDownloadUseCase } from "../application/get-submission-file-download.use-case";
import type { GetTeacherSubmissionUseCase } from "../application/get-teacher-submission.use-case";
import type { ListMyAssignmentsUseCase } from "../application/list-my-assignments.use-case";
import type { RequestRevisionUseCase } from "../application/request-revision.use-case";
import type { SaveDraftUseCase } from "../application/save-draft.use-case";
import type { SetExemptionUseCase } from "../application/set-exemption.use-case";
import type { SubmitAssignmentUseCase } from "../application/submit-assignment.use-case";

interface Deps {
  guards: AuthGuards;
  listMine: ListMyAssignmentsUseCase;
  getMine: GetMyAssignmentUseCase;
  saveDraft: SaveDraftUseCase;
  submit: SubmitAssignmentUseCase;
  roster: GetRosterUseCase;
  getSubmission: GetTeacherSubmissionUseCase;
  requestRevision: RequestRevisionUseCase;
  setExemption: SetExemptionUseCase;
  download: GetSubmissionFileDownloadUseCase;
}

const tags = ["Entregas"];
/** Idempotency-Key opcional (AGENTS §5): un reintento del envío devuelve el mismo comprobante. */
const SubmitHeaders = z.object({ "idempotency-key": z.string().min(8).max(100).optional() });

export function createSubmissionsRoutes(d: Deps) {
  const student = d.guards.requireRoles("student");
  const teacher = d.guards.requireRoles("teacher");
  const teacherOrStudent = d.guards.requireRoles("teacher", "student");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/my/assignments",
        tags,
        summary: "Actividades del alumno con su estado",
        middleware: [student] as const,
        request: { query: z.object({ courseId: z.uuid().optional() }) },
        responses: { 200: jsonResponse(z.array(StudentAssignmentSummarySchema), "Actividades") },
      }),
      async (c) => c.json(await d.listMine.execute(c.get("actor"), c.req.valid("query").courseId), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/my/assignments/{id}",
        tags,
        summary: "Actividad del alumno con su entrega",
        middleware: [student] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(StudentAssignmentSchema, "Actividad") },
      }),
      async (c) => c.json(await d.getMine.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/my/assignments/{id}/draft",
        tags,
        summary: "Guardar borrador (no cuenta como entrega)",
        middleware: [student] as const,
        request: { params: IdParams, body: jsonBody(SubmissionContentSchema) },
        responses: { 204: { description: "Borrador guardado" } },
      }),
      async (c) => {
        await d.saveDraft.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"));
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/my/assignments/{id}/submissions",
        tags,
        summary: "Enviar una versión (devuelve el comprobante con folio)",
        middleware: [student] as const,
        request: { params: IdParams, headers: SubmitHeaders, body: jsonBody(SubmissionContentSchema) },
        responses: { 201: jsonResponse(ReceiptSchema, "Comprobante") },
      }),
      async (c) => {
        const key = c.req.valid("header")["idempotency-key"] ?? null;
        return c.json(await d.submit.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"), key), 201);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/assignments/{id}/roster",
        tags,
        summary: "Entregas por alumno destinatario (docente)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(RosterSchema, "Alumnos y entregas") },
      }),
      async (c) => c.json(await d.roster.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/assignments/{id}/exemptions",
        tags,
        summary: "Exentar o quitar el exento a un alumno",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(ExemptionBodySchema) },
        responses: { 204: { description: "Actualizado" } },
      }),
      async (c) => {
        await d.setExemption.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"));
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/submissions/{id}",
        tags,
        summary: "Entrega con sus versiones (docente de la clase)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(TeacherSubmissionSchema, "Entrega") },
      }),
      async (c) => c.json(await d.getSubmission.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/submissions/{id}/revision",
        tags,
        summary: "Solicitar corrección con nuevo plazo",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(RevisionBodySchema) },
        responses: { 204: { description: "Corrección solicitada" } },
      }),
      async (c) => {
        await d.requestRevision.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"));
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/submissions/{id}/files/{fileId}/url",
        tags,
        summary: "URL temporal de descarga de un archivo de la entrega",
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
