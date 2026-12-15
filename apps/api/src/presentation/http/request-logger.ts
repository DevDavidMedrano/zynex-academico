import type { MiddlewareHandler } from "hono";
import type { Logger } from "../../shared/kernel/logger";

/** Un log estructurado por petición, con su `requestId`. Sin cuerpos ni cabeceras sensibles. */
export function requestLogger(logger: Logger): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();
    await next();
    logger.info(
      {
        requestId: c.get("requestId"),
        method: c.req.method,
        path: c.req.path,
        status: c.res.status,
        ms: Math.round(performance.now() - start),
      },
      "request",
    );
  };
}
