import { createRoute, z } from "@hono/zod-openapi";
import {
  CourseDetailSchema,
  CourseSchema,
  CreateCourseBodySchema,
  EnrollBodySchema,
  GroupSchema,
  ImportRequestSchema,
  ImportResultSchema,
  NamedBodySchema,
  SubjectSchema,
  UpdateCourseBodySchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { ChangeCourseTeacherUseCase } from "../application/change-course-teacher.use-case";
import type { CreateCourseUseCase } from "../application/create-course.use-case";
import type { DeleteCatalogItemUseCase } from "../application/delete-catalog-item.use-case";
import type { DeleteCourseUseCase } from "../application/delete-course.use-case";
import type { EnrollStudentsUseCase } from "../application/enroll-students.use-case";
import type { GetCourseDetailUseCase } from "../application/get-course-detail.use-case";
import type { ImportRosterUseCase } from "../application/import-roster.use-case";
import type { ListCatalogUseCase } from "../application/list-catalog.use-case";
import type { ListCoursesUseCase } from "../application/list-courses.use-case";
import type { SaveCatalogItemUseCase } from "../application/save-catalog-item.use-case";
import type { UnenrollStudentUseCase } from "../application/unenroll-student.use-case";

interface Deps {
  guards: AuthGuards;
  listCatalog: ListCatalogUseCase;
  saveCatalog: SaveCatalogItemUseCase;
  deleteCatalog: DeleteCatalogItemUseCase;
  listCourses: ListCoursesUseCase;
  getCourse: GetCourseDetailUseCase;
  createCourse: CreateCourseUseCase;
  changeTeacher: ChangeCourseTeacherUseCase;
  deleteCourse: DeleteCourseUseCase;
  enroll: EnrollStudentsUseCase;
  unenroll: UnenrollStudentUseCase;
  importRoster: ImportRosterUseCase;
}

const tags = ["Estructura académica"];
const ItemSchema = z.object({ id: z.string(), name: z.string() });

export function createAcademicRoutes(d: Deps) {
  const anyUser = d.guards.authenticate();
  const admin = d.guards.requireRoles("institution_admin");
  const router = createRouter();

  // Grupos y materias comparten las mismas operaciones.
  for (const [kind, path, schema] of [
    ["group", "/groups", GroupSchema],
    ["subject", "/subjects", SubjectSchema],
  ] as const) {
    router
      .openapi(
        createRoute({
          method: "get",
          path,
          tags,
          middleware: [admin] as const,
          responses: { 200: jsonResponse(z.array(schema), "Lista") },
        }),
        async (c) => c.json(await d.listCatalog.execute(c.get("actor"), kind), 200),
      )
      .openapi(
        createRoute({
          method: "post",
          path,
          tags,
          middleware: [admin] as const,
          request: { body: jsonBody(NamedBodySchema) },
          responses: { 201: jsonResponse(ItemSchema, "Creado") },
        }),
        async (c) => {
          const { id, name } = await d.saveCatalog.execute(c.get("actor"), kind, c.req.valid("json").name);
          return c.json({ id, name }, 201);
        },
      )
      .openapi(
        createRoute({
          method: "patch",
          path: `${path}/{id}`,
          tags,
          middleware: [admin] as const,
          request: { params: IdParams, body: jsonBody(NamedBodySchema) },
          responses: { 200: jsonResponse(ItemSchema, "Renombrado") },
        }),
        async (c) => {
          const actor = c.get("actor");
          const { id, name } = await d.saveCatalog.execute(
            actor,
            kind,
            c.req.valid("json").name,
            c.req.valid("param").id,
          );
          return c.json({ id, name }, 200);
        },
      )
      .openapi(
        createRoute({
          method: "delete",
          path: `${path}/{id}`,
          tags,
          middleware: [admin] as const,
          request: { params: IdParams },
          responses: { 204: { description: "Borrado" } },
        }),
        async (c) => {
          await d.deleteCatalog.execute(c.get("actor"), kind, c.req.valid("param").id);
          return c.body(null, 204);
        },
      );
  }

  return router
    .openapi(
      createRoute({
        method: "get",
        path: "/courses",
        tags,
        summary: "Clases visibles para el usuario (admin: todas; docente: las suyas; alumno: sus materias)",
        middleware: [anyUser] as const,
        responses: { 200: jsonResponse(z.array(CourseSchema), "Clases") },
      }),
      async (c) => c.json(await d.listCourses.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/courses",
        tags,
        middleware: [admin] as const,
        request: { body: jsonBody(CreateCourseBodySchema) },
        responses: { 201: jsonResponse(z.object({ id: z.string() }), "Clase creada") },
      }),
      async (c) => c.json({ id: (await d.createCourse.execute(c.get("actor"), c.req.valid("json"))).id }, 201),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/courses/{id}",
        tags,
        summary: "Detalle de una clase (la lista de alumnos solo para el admin y su docente)",
        middleware: [anyUser] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(CourseDetailSchema, "Clase") },
      }),
      async (c) => c.json(await d.getCourse.execute(c.get("actor"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "patch",
        path: "/courses/{id}",
        tags,
        summary: "Cambiar el docente de una clase",
        middleware: [admin] as const,
        request: { params: IdParams, body: jsonBody(UpdateCourseBodySchema) },
        responses: { 204: { description: "Docente cambiado" } },
      }),
      async (c) => {
        await d.changeTeacher.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json").teacherId);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/courses/{id}",
        tags,
        middleware: [admin] as const,
        request: { params: IdParams },
        responses: { 204: { description: "Clase borrada" } },
      }),
      async (c) => {
        await d.deleteCourse.execute(c.get("actor"), c.req.valid("param").id);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/courses/{id}/enrollments",
        tags,
        middleware: [admin] as const,
        request: { params: IdParams, body: jsonBody(EnrollBodySchema) },
        responses: { 200: jsonResponse(z.object({ enrolled: z.number().int() }), "Alumnos inscritos") },
      }),
      async (c) =>
        c.json(await d.enroll.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json").studentIds), 200),
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/courses/{id}/enrollments/{studentId}",
        tags,
        middleware: [admin] as const,
        request: { params: IdParams.extend({ studentId: z.uuid() }) },
        responses: { 204: { description: "Alumno dado de baja de la clase" } },
      }),
      async (c) => {
        const { id, studentId } = c.req.valid("param");
        await d.unenroll.execute(c.get("actor"), id, studentId);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/imports",
        tags: ["Administración"],
        summary: "Importar usuarios, clases o inscripciones (todo o nada; dryRun = vista previa)",
        middleware: [admin] as const,
        request: { body: jsonBody(ImportRequestSchema) },
        responses: { 200: jsonResponse(ImportResultSchema, "Resultado de la importación") },
      }),
      async (c) => c.json(await d.importRoster.execute(c.get("actor"), c.req.valid("json")), 200),
    );
}
