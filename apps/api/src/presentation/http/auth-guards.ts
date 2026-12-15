import type { MiddlewareHandler } from "hono";
import type { Role } from "../../shared/kernel/actor";
import type { AppEnv } from "./app-env";

/** Guardias de sesión que implementa el módulo de identidad y usan las rutas de todos los módulos. */
export interface AuthGuards {
  /** Exige sesión válida y cuenta activa. Con contraseña temporal solo deja pasar si `allowPendingPasswordChange`. */
  authenticate(options?: { allowPendingPasswordChange?: boolean }): MiddlewareHandler<AppEnv>;
  /** Exige sesión y uno de los roles indicados. */
  requireRoles(...roles: Role[]): MiddlewareHandler<AppEnv>;
}
