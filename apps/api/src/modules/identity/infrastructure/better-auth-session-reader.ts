import type { Role } from "../../../shared/kernel/actor";
import type { SessionInfo, SessionReader } from "../application/ports/session-reader.port";
import type { Auth } from "./better-auth";

const ROLES: readonly Role[] = ["student", "teacher", "institution_admin", "platform_admin"];
const isRole = (value: unknown): value is Role =>
  typeof value === "string" && (ROLES as readonly string[]).includes(value);

export class BetterAuthSessionReader implements SessionReader {
  constructor(private readonly auth: Auth) {}

  async read(headers: Headers): Promise<SessionInfo | null> {
    const result = await this.auth.api.getSession({ headers });
    if (!result) return null;
    const { user } = result;
    if (!isRole(user.role)) return null;
    return {
      sessionId: result.session.id,
      userId: user.id,
      institutionId: String(user.institutionId),
      role: user.role,
      active: Boolean(user.active),
      mustChangePassword: Boolean(user.mustChangePassword),
    };
  }
}
