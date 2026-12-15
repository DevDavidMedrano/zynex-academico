import { getConnInfo } from "@hono/node-server/conninfo";
import type { Context } from "hono";
import type { AppEnv } from "../../../presentation/http/app-env";
import { type AttemptLimiter, signInKey } from "../application/attempt-limiter";

/** Cabecera interna con la IP del cliente que lee Better Auth; cualquier valor enviado por el cliente se descarta. */
export const CLIENT_IP_HEADER = "x-zynex-client-ip";

interface SignInHandlerDeps {
  authHandler: (request: Request) => Promise<Response>;
  limiter: AttemptLimiter;
  /** IPs de los proxies de confianza (p. ej. el nginx de producción). Solo de ellos se acepta `X-Real-IP`. */
  trustedProxies: readonly string[];
}

function socketIp(c: Context<AppEnv>): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined; // Peticiones en memoria (pruebas): no hay socket.
  }
}

/**
 * Inicio de sesión con matrícula: IP real para el límite por IP de Better Auth (sin confiar en X-Forwarded-For
 * del cliente) y bloqueo progresivo por cuenta, que no depende de la IP.
 */
export function createSignInHandler({ authHandler, limiter, trustedProxies }: SignInHandlerDeps) {
  return async (c: Context<AppEnv>) => {
    const peer = socketIp(c);
    const forwarded = c.req.header("x-real-ip");
    const clientIp = peer && trustedProxies.includes(peer) && forwarded ? forwarded : (peer ?? "unknown");

    const body: unknown = await c.req.raw
      .clone()
      .json()
      .catch(() => null);
    const raw = typeof body === "object" && body !== null && "username" in body ? body.username : undefined;
    const key = typeof raw === "string" && raw.trim() ? signInKey(raw.trim().toLowerCase()) : null;
    if (key) await limiter.assertAllowed(key);

    const headers = new Headers(c.req.raw.headers);
    headers.delete("x-forwarded-for");
    headers.set(CLIENT_IP_HEADER, clientIp);
    const response = await authHandler(new Request(c.req.raw, { headers }));

    if (key && response.status === 200) await limiter.reset(key);
    else if (key && response.status === 401) await limiter.recordFailure(key);
    return response;
  };
}
