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

/**
 * Código SQLSTATE de PostgreSQL de un error de base de datos (Drizzle lo envuelve en `cause`), sin depender del driver.
 * 23505 = violación de unicidad: ocurre cuando dos peticiones simultáneas pasan la validación previa del caso de uso.
 */
function sqlState(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; current && typeof current === "object" && depth < 3; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Único lugar donde los errores se traducen a HTTP. Nunca se exponen stack traces. */
export function createErrorHandler(logger: Logger) {
  return (err: Error, c: Context) => {
    if (err instanceof DomainError) {
      return c.json(body(err.code, err.message, err.details), statusOf(err));
    }
    if (err instanceof HTTPException) {
      return c.json(body("HTTP_ERROR", err.message || "Solicitud no válida."), err.status);
    }
    const state = sqlState(err);
    if (state === "23505") {
      return c.json(body("CONFLICT", "El registro ya existe. Actualiza la página e inténtalo de nuevo."), 409);
    }
    // Sin el mensaje ni los parámetros de la consulta: pueden contener nombres, matrículas o hashes (datos de menores).
    logger.error(
      {
        errorName: err.name,
        sqlState: state,
        requestId: c.get("requestId"),
        path: c.req.path,
        stack: state ? undefined : err.stack,
      },
      "Error no controlado",
    );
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
