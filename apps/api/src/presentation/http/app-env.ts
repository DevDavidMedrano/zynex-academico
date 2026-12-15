import type { Actor } from "../../shared/kernel/actor";

/** Variables del contexto de Hono disponibles en todas las rutas. `actor` existe solo tras el guardia de sesión. */
export interface AppEnv {
  Variables: {
    actor: Actor;
    /** Sesión actual (para cerrar las demás al cambiar la contraseña). */
    sessionId: string;
    requestId: string;
  };
}
