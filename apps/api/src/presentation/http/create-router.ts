import { OpenAPIHono } from "@hono/zod-openapi";
import { validationHook } from "./error-handler";

/**
 * Router de módulo: todos los routers se crean aquí para heredar el formato común de errores de validación (422).
 * Un `new OpenAPIHono()` suelto respondería con el formato por defecto de @hono/zod-openapi.
 */
export function createRouter() {
  return new OpenAPIHono({ defaultHook: validationHook });
}
