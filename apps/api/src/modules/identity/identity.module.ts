import type { Database } from "../../infrastructure/db/client";
import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import { AttemptLimiter } from "./application/attempt-limiter";
import { ChangeOwnPasswordUseCase } from "./application/change-own-password.use-case";
import { CreateUserUseCase } from "./application/create-user.use-case";
import { GetMeUseCase } from "./application/get-me.use-case";
import { ListUsersUseCase } from "./application/list-users.use-case";
import { ResetUserPasswordUseCase } from "./application/reset-user-password.use-case";
import { UpdateUserUseCase } from "./application/update-user.use-case";
import { createAuth } from "./infrastructure/better-auth";
import { BetterAuthPasswordHasher } from "./infrastructure/better-auth-password-hasher";
import { BetterAuthSessionReader } from "./infrastructure/better-auth-session-reader";
import { DrizzleAttemptThrottleRepository } from "./infrastructure/drizzle-attempt-throttle.repository";
import { DrizzleUserAccountRepository } from "./infrastructure/drizzle-user-account.repository";
import { ReadableTemporaryPasswordGenerator } from "./infrastructure/readable-temporary-password";
import { createAuthGuards } from "./presentation/auth-guards";
import { createIdentityRoutes } from "./presentation/identity.routes";
import { CLIENT_IP_HEADER, createSignInHandler } from "./presentation/sign-in.handler";

export interface IdentityModuleDeps {
  db: Database;
  dbContext: DbContext;
  clock: Clock;
  ids: IdGenerator;
  audit: AuditTrail;
  auth: { secret: string; baseURL: string; trustedOrigins: string[]; production: boolean; trustedProxies: string[] };
}

/** Usuarios, sesiones y permisos. Expone los guardias para que los demás módulos protejan sus rutas. */
export function createIdentityModule({ db, dbContext, clock, ids, audit, auth: authConfig }: IdentityModuleDeps) {
  const { trustedProxies, ...betterAuthConfig } = authConfig;
  const auth = createAuth({ db, ...betterAuthConfig, clientIpHeader: CLIENT_IP_HEADER });
  const limiter = new AttemptLimiter(new DrizzleAttemptThrottleRepository(dbContext), clock);
  const users = new DrizzleUserAccountRepository(dbContext);
  const hasher = new BetterAuthPasswordHasher();
  const deps = {
    users,
    hasher,
    tempPasswords: new ReadableTemporaryPasswordGenerator(),
    clock,
    ids,
    uow: dbContext.uow,
    audit,
  };

  const createUser = new CreateUserUseCase(deps);
  const guards = createAuthGuards(new BetterAuthSessionReader(auth));
  const router = createIdentityRoutes({
    guards,
    getMe: new GetMeUseCase(users),
    changeOwnPassword: new ChangeOwnPasswordUseCase({ users, hasher, uow: dbContext.uow, audit, limiter }),
    listUsers: new ListUsersUseCase(users),
    createUser,
    updateUser: new UpdateUserUseCase(deps),
    resetUserPassword: new ResetUserPasswordUseCase(deps),
  });

  return {
    router,
    guards,
    /** Manejador de Better Auth para /api/auth/* (inicio y cierre de sesión). */
    authHandler: (request: Request) => auth.handler(request),
    /** Inicio de sesión con IP real y bloqueo por cuenta (envuelve a Better Auth). */
    signInHandler: createSignInHandler({ authHandler: (r) => auth.handler(r), limiter, trustedProxies }),
    /** API para otros módulos (por ejemplo, la importación CSV y la validación de docentes y alumnos). */
    api: {
      createUser,
      findUsersByIds: (institutionId: string, userIds: readonly string[]) => users.findByIds(institutionId, userIds),
      activeUserIds: (institutionId: string, roles: readonly ("student" | "teacher")[]) =>
        users.activeIds(institutionId, roles),
      findUserByUsername: (institutionId: string, username: string) => users.findByUsername(institutionId, username),
      existingUsernames: (usernames: readonly string[]) => users.existingUsernames(usernames),
      findUsersByUsernames: (institutionId: string, usernames: readonly string[]) =>
        users.findByUsernames(institutionId, usernames),
    },
  };
}
