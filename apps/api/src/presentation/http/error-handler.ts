import type { ApiError } from "@zynex/contracts";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  ConflictError,
  DomainError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  UnauthorizedError,
  ValidationError,
} from "../../shared/kernel/domain-error";
import type { Logger } from "../../shared/kernel/logger";

/**
 * Los errores de cada módulo (por ejemplo, DeadlinePassedError) deben heredar de una de estas clases base
 * para que el mapeo a HTTP siga en un solo lugar.
 */
const statusOf = (error: DomainError): ContentfulStatusCode => {
  if (error instanceof ValidationError) return 422;
  if (error instanceof UnauthorizedError) return 401;
  if (error instanceof ForbiddenError) return 403;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  if (error instanceof RateLimitedError) return 429;
  return 400;
};

const body = (code: string, message: string, details?: unknown): ApiError => ({
  error: details === undefined ? { code, message } : { code, message, details },
});

/** Único lugar donde los errores se traducen a HTTP. Nunca se exponen stack traces. */
export function createErrorHandler(logger: Logger) {
  return (err: Error, c: Context) => {
    if (err instanceof DomainError) {
      return c.json(body(err.code, err.message, err.details), statusOf(err));
    }
    if (err instanceof HTTPException) {
      return c.json(body("HTTP_ERROR", err.message || "Solicitud no válida."), err.status);
    }
    logger.error({ err, requestId: c.get("requestId"), path: c.req.path }, "Error no controlado");
    return c.json(body("INTERNAL_ERROR", "Ocurrió un error inesperado. Intenta de nuevo."), 500);
  };
}

export const notFoundHandler = (c: Context) =>
  c.json(body("NOT_FOUND", `No existe la ruta ${c.req.method} ${c.req.path}.`), 404);

/** Errores de validación de Zod en rutas OpenAPI → 422 con el formato común. */
export const validationHook = (
  result: { success: true } | { success: false; error: { issues: readonly unknown[] } },
  c: Context,
) => {
  if (!result.success) {
    return c.json(body("VALIDATION_FAILED", "Los datos enviados no son válidos.", result.error.issues), 422);
  }
  return undefined;
};
