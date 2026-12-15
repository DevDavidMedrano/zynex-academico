import { createRoute, z } from "@hono/zod-openapi";
import { InstitutionSettingsSchema, TermBodySchema, TermSchema, UpdateInstitutionBodySchema } from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { DeleteTermUseCase } from "../application/delete-term.use-case";
import type { GetInstitutionSettingsUseCase } from "../application/get-institution-settings.use-case";
import type { ListTermsUseCase } from "../application/list-terms.use-case";
import type { SaveTermUseCase } from "../application/save-term.use-case";
import type { UpdateInstitutionSettingsUseCase } from "../application/update-institution-settings.use-case";

interface Deps {
  guards: AuthGuards;
  getSettings: GetInstitutionSettingsUseCase;
  updateSettings: UpdateInstitutionSettingsUseCase;
  listTerms: ListTermsUseCase;
  saveTerm: SaveTermUseCase;
  deleteTerm: DeleteTermUseCase;
}

const tags = ["Escuela"];

export function createInstitutionsRoutes(d: Deps) {
  const anyUser = d.guards.authenticate();
  const admin = d.guards.requireRoles("institution_admin");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/institution",
        tags,
        summary: "Configuración de la escuela",
        middleware: [anyUser] as const,
        responses: { 200: jsonResponse(InstitutionSettingsSchema, "Configuración") },
      }),
      async (c) => c.json(await d.getSettings.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "patch",
        path: "/institution",
        tags,
        summary: "Cambiar la configuración (al cambiar la escala se convierten mínimo y umbral)",
        middleware: [admin] as const,
        request: { body: jsonBody(UpdateInstitutionBodySchema) },
        responses: { 200: jsonResponse(InstitutionSettingsSchema, "Configuración actualizada") },
      }),
      async (c) => c.json(await d.updateSettings.execute(c.get("actor"), c.req.valid("json")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/terms",
        tags,
        summary: "Periodos del ciclo",
        middleware: [anyUser] as const,
        responses: { 200: jsonResponse(z.array(TermSchema), "Periodos") },
      }),
      async (c) => c.json(await d.listTerms.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/terms",
        tags,
        summary: "Crear periodo",
        middleware: [admin] as const,
        request: { body: jsonBody(TermBodySchema) },
        responses: { 201: jsonResponse(TermSchema, "Periodo creado") },
      }),
      async (c) => c.json(await d.saveTerm.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "put",
        path: "/terms/{id}",
        tags,
        summary: "Editar periodo",
        middleware: [admin] as const,
        request: { params: IdParams, body: jsonBody(TermBodySchema) },
        responses: { 200: jsonResponse(TermSchema, "Periodo actualizado") },
      }),
      async (c) => c.json(await d.saveTerm.execute(c.get("actor"), c.req.valid("json"), c.req.valid("param").id), 200),
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/terms/{id}",
        tags,
        summary: "Borrar periodo (no el actual)",
        middleware: [admin] as const,
        request: { params: IdParams },
        responses: { 204: { description: "Periodo borrado" } },
      }),
      async (c) => {
        await d.deleteTerm.execute(c.get("actor"), c.req.valid("param").id);
        return c.body(null, 204);
      },
    );
}
