import { createRoute, z } from "@hono/zod-openapi";
import {
  AnswersBodySchema,
  AttemptReceiptSchema,
  AttemptReviewSchema,
  ExamBodySchema,
  ExamResultsSchema,
  ReviewAttemptBodySchema,
  StudentExamSchema,
  StudentExamSummarySchema,
  TeacherExamSchema,
  TeacherExamSummarySchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { csvResponse } from "../../../presentation/http/csv";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { DeleteExamUseCase } from "../application/delete-exam.use-case";
import type { ExportExamResultsUseCase } from "../application/export-exam-results.use-case";
import type { GetAttemptReviewUseCase } from "../application/get-attempt-review.use-case";
import type { GetStudentExamUseCase } from "../application/get-student-exam.use-case";
import type { GetTeacherExamUseCase } from "../application/get-teacher-exam.use-case";
import type { ListExamResultsUseCase } from "../application/list-exam-results.use-case";
import type { ListStudentExamsUseCase } from "../application/list-student-exams.use-case";
import type { ListTeacherExamsUseCase } from "../application/list-teacher-exams.use-case";
import type { ReviewAttemptUseCase } from "../application/review-attempt.use-case";
import type { SaveAnswersUseCase } from "../application/save-answers.use-case";
import type { SaveExamUseCase } from "../application/save-exam.use-case";
import type { StartAttemptUseCase } from "../application/start-attempt.use-case";
import type { SubmitAttemptUseCase } from "../application/submit-attempt.use-case";

interface Deps {
  guards: AuthGuards;
  list: ListTeacherExamsUseCase;
  save: SaveExamUseCase;
  get: GetTeacherExamUseCase;
  remove: DeleteExamUseCase;
  results: ListExamResultsUseCase;
  review: GetAttemptReviewUseCase;
  grade: ReviewAttemptUseCase;
  listMine: ListStudentExamsUseCase;
  getMine: GetStudentExamUseCase;
  start: StartAttemptUseCase;
  saveAnswers: SaveAnswersUseCase;
  submit: SubmitAttemptUseCase;
  exportResults: ExportExamResultsUseCase;
}

const tags = ["Exámenes"];

export function createExamsRoutes(d: Deps) {
  const teacher = d.guards.requireRoles("teacher");
  const student = d.guards.requireRoles("student");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/exams",
        tags,
        summary: "Exámenes de las clases del docente",
        middleware: [teacher] as const,
        request: { query: z.object({ courseId: z.uuid().optional() }) },
        responses: { 200: jsonResponse(z.array(TeacherExamSummarySchema), "Exámenes") },
      }),
      async (c) => c.json(await d.list.execute(c.get("actor"), c.req.valid("query").courseId), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/exams",
        tags,
        summary: "Crear examen en línea",
        middleware: [teacher] as const,
        request: { body: jsonBody(ExamBodySchema) },
        responses: { 201: jsonResponse(TeacherExamSchema, "Examen creado") },
      }),
      async (c) => c.json(await d.save.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/exams/{id}",
        tags,
        summary: "Examen con respuestas (docente)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(TeacherExamSchema, "Examen") },
      }),
      async (c) => c.json(await d.get.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/exams/{id}",
        tags,
        summary: "Editar examen (preguntas bloqueadas con intentos)",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(ExamBodySchema) },
        responses: { 200: jsonResponse(TeacherExamSchema, "Examen actualizado") },
      }),
      async (c) => c.json(await d.save.execute(c.get("actor"), c.req.valid("json"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/exams/{id}",
        tags,
        summary: "Borrar examen (solo sin intentos)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 204: { description: "Examen borrado" } },
      }),
      async (c) => {
        await d.remove.execute(c.get("actor"), c.req.valid("param").id);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/exams/{id}/results",
        tags,
        summary: "Resultados por alumno",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(ExamResultsSchema, "Resultados") },
      }),
      async (c) => c.json(await d.results.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/exams/{id}/results.csv",
        tags,
        summary: "Resultados en CSV",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: {
          200: { description: "CSV (UTF-8 con BOM)", content: { "text/csv": { schema: { type: "string" } } } },
        },
      }),
      async (c) => csvResponse(await d.exportResults.execute(c.get("actor"), c.req.valid("param").id)),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/exam-attempts/{id}",
        tags,
        summary: "Intento para revisar (docente)",
        middleware: [teacher] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(AttemptReviewSchema, "Intento") },
      }),
      async (c) => c.json(await d.review.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/exam-attempts/{id}/review",
        tags,
        summary: "Calificar un intento (puntos por pregunta; borrador o publicar)",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(ReviewAttemptBodySchema) },
        responses: { 204: { description: "Revisión guardada" } },
      }),
      async (c) => {
        await d.grade.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"));
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/my/exams",
        tags,
        summary: "Exámenes del alumno",
        middleware: [student] as const,
        responses: { 200: jsonResponse(z.array(StudentExamSummarySchema), "Exámenes") },
      }),
      async (c) => c.json(await d.listMine.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/my/exams/{id}",
        tags,
        summary: "Examen del alumno (intento en curso sin respuestas correctas)",
        middleware: [student] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(StudentExamSchema, "Examen") },
      }),
      async (c) => c.json(await d.getMine.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/my/exams/{id}/attempts",
        tags,
        summary: "Iniciar o reanudar un intento (el reloj lo fija el servidor)",
        middleware: [student] as const,
        request: { params: IdParams },
        responses: { 201: jsonResponse(z.object({ attemptId: z.string() }), "Intento") },
      }),
      async (c) => c.json(await d.start.execute(c.get("actor"), c.req.valid("param").id), 201),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/my/exam-attempts/{id}/answers",
        tags,
        summary: "Guardar respuestas (autoguardado)",
        middleware: [student] as const,
        request: { params: IdParams, body: jsonBody(AnswersBodySchema) },
        responses: { 200: jsonResponse(z.object({ savedAt: z.iso.datetime() }), "Guardado") },
      }),
      async (c) =>
        c.json(await d.saveAnswers.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json").answers), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/my/exam-attempts/{id}/submit",
        tags,
        summary: "Enviar el intento (irreversible)",
        middleware: [student] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(AttemptReceiptSchema, "Comprobante") },
      }),
      async (c) => c.json(await d.submit.execute(c.get("actor"), c.req.valid("param").id), 200),
    );
}
