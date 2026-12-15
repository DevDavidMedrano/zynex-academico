import { OpenAPIHono } from "@hono/zod-openapi";
import type { AppEnv } from "./app-env";
import { validationHook } from "./error-handler";

/**
 * Router de módulo: todos los routers se crean aquí para heredar el formato común de errores de validación (422)
 * y el tipo del contexto (`c.get("actor")`). Un `new OpenAPIHono()` suelto respondería con el formato por defecto.
 */
export function createRouter() {
  return new OpenAPIHono<AppEnv>({ defaultHook: validationHook });
}
