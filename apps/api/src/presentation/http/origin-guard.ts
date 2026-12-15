import type { MiddlewareHandler } from "hono";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Defensa contra CSRF para la API JSON: toda mutación debe traer `Origin` igual al de la web.
 * (`hono/csrf` solo revisa formularios; un `fetch` con JSON desde otro sitio pasaría.)
 * Los navegadores siempre envían `Origin` en POST/PUT/PATCH/DELETE; los clientes sin navegador deben enviarlo.
 */
export function originGuard(allowedOrigin: string): MiddlewareHandler {
  return async (c, next) => {
    if (!SAFE_METHODS.has(c.req.method) && c.req.header("origin") !== allowedOrigin) {
      return c.json({ error: { code: "FORBIDDEN_ORIGIN", message: "Origen de la solicitud no permitido." } }, 403);
    }
    await next();
  };
}
