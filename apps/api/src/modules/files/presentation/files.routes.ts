import { createRoute } from "@hono/zod-openapi";
import { FileInfoSchema, UploadRequestBodySchema, UploadTicketSchema } from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { ConfirmUploadUseCase } from "../application/confirm-upload.use-case";
import type { RequestUploadUseCase } from "../application/request-upload.use-case";

interface Deps {
  guards: AuthGuards;
  requestUpload: RequestUploadUseCase;
  confirmUpload: ConfirmUploadUseCase;
}

const tags = ["Archivos"];

export function createFilesRoutes(d: Deps) {
  const anyUser = d.guards.authenticate();
  return createRouter()
    .openapi(
      createRoute({
        method: "post",
        path: "/files/uploads",
        tags,
        summary: "Pedir una URL firmada (5 min) para subir un archivo",
        middleware: [anyUser] as const,
        request: { body: jsonBody(UploadRequestBodySchema) },
        responses: { 201: jsonResponse(UploadTicketSchema, "URL de subida") },
      }),
      async (c) => c.json(await d.requestUpload.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/files/{id}/confirm",
        tags,
        summary: "Confirmar la subida: el servidor verifica tamaño y tipo real",
        middleware: [anyUser] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(FileInfoSchema, "Archivo verificado") },
      }),
      async (c) => c.json(await d.confirmUpload.execute(c.get("actor"), c.req.valid("param").id), 200),
    );
}
