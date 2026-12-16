import { createRoute } from "@hono/zod-openapi";
import {
  AttendanceRangeQuerySchema,
  CourseAttendanceSchema,
  MyAttendanceSchema,
  RollCallBodySchema,
  RollCallQuerySchema,
  RollCallSchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { GetCourseAttendanceUseCase } from "../application/get-course-attendance.use-case";
import type { GetMyAttendanceUseCase } from "../application/get-my-attendance.use-case";
import type { GetRollCallUseCase } from "../application/get-roll-call.use-case";
import type { SaveRollCallUseCase } from "../application/save-roll-call.use-case";

interface Deps {
  guards: AuthGuards;
  getRollCall: GetRollCallUseCase;
  saveRollCall: SaveRollCallUseCase;
  courseSummary: GetCourseAttendanceUseCase;
  mine: GetMyAttendanceUseCase;
}

const tags = ["Asistencia"];

export function createAttendanceRoutes(d: Deps) {
  const teacher = d.guards.requireRoles("teacher");
  const student = d.guards.requireRoles("student");
  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/courses/{id}/attendance/roll-call",
        tags,
        summary: "Pase de lista de un día",
        middleware: [teacher] as const,
        request: { params: IdParams, query: RollCallQuerySchema },
        responses: { 200: jsonResponse(RollCallSchema, "Pase de lista") },
      }),
      async (c) =>
        c.json(await d.getRollCall.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("query").date), 200),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/courses/{id}/attendance/roll-call",
        tags,
        summary: "Guardar el pase de lista (sin fechas futuras; cada alumno con estado)",
        middleware: [teacher] as const,
        request: { params: IdParams, body: jsonBody(RollCallBodySchema) },
        responses: { 204: { description: "Guardado" } },
      }),
      async (c) => {
        await d.saveRollCall.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json"));
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/courses/{id}/attendance",
        tags,
        summary: "Asistencia de la clase en el periodo",
        middleware: [teacher] as const,
        request: { params: IdParams, query: AttendanceRangeQuerySchema },
        responses: { 200: jsonResponse(CourseAttendanceSchema, "Resumen") },
      }),
      async (c) =>
        c.json(
          await d.courseSummary.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("query").termId),
          200,
        ),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/my/attendance",
        tags,
        summary: "Asistencia del alumno",
        middleware: [student] as const,
        request: { query: AttendanceRangeQuerySchema },
        responses: { 200: jsonResponse(MyAttendanceSchema, "Asistencia") },
      }),
      async (c) => c.json(await d.mine.execute(c.get("actor"), c.req.valid("query").termId), 200),
    );
}
