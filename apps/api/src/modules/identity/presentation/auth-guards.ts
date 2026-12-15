import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { ForbiddenError, UnauthorizedError } from "../../../shared/kernel/domain-error";
import type { SessionReader } from "../application/ports/session-reader.port";
import { PasswordChangeRequiredError } from "../domain/identity.errors";

export function createAuthGuards(sessions: SessionReader): AuthGuards {
  const authenticate: AuthGuards["authenticate"] =
    (options = {}) =>
    async (c, next) => {
      const session = await sessions.read(c.req.raw.headers);
      if (!session?.active) throw new UnauthorizedError("Inicia sesión para continuar.");
      if (session.mustChangePassword && !options.allowPendingPasswordChange) {
        throw new PasswordChangeRequiredError("Debes cambiar tu contraseña temporal antes de continuar.");
      }
      c.set("sessionId", session.sessionId);
      c.set("actor", { userId: session.userId, institutionId: session.institutionId, role: session.role });
      await next();
    };

  const requireRoles: AuthGuards["requireRoles"] =
    (...roles) =>
    async (c, next) =>
      authenticate()(c, async () => {
        if (!roles.includes(c.get("actor").role)) {
          throw new ForbiddenError("No tienes permiso para realizar esta acción.");
        }
        await next();
      });

  return { authenticate, requireRoles };
}
