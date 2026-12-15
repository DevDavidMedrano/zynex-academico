import type { Context, Next } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { DrizzleAuditTrail } from "./infrastructure/audit/drizzle-audit-trail";
import { SystemClock } from "./infrastructure/clock/system-clock";
import type { Env } from "./infrastructure/config/env";
import type { Database } from "./infrastructure/db/client";
import { createDbContext } from "./infrastructure/db/db-context";
import { UuidGenerator } from "./infrastructure/ids/uuid-generator";
import type { DirectoryUser, UserDirectory } from "./modules/academic";
import { createAcademicModule } from "./modules/academic/academic.module";
import { normalizeUsername, type UserAccount } from "./modules/identity";
import { createIdentityModule } from "./modules/identity/identity.module";
import { createInstitutionsModule } from "./modules/institutions/institutions.module";
import { createSystemModule } from "./modules/system/system.module";
import { createRouter } from "./presentation/http/create-router";
import { createErrorHandler, notFoundHandler } from "./presentation/http/error-handler";
import { originGuard } from "./presentation/http/origin-guard";
import { requestLogger } from "./presentation/http/request-logger";
import type { Logger } from "./shared/kernel/logger";

export interface AppDeps {
  env: Env;
  logger: Logger;
  db: Database;
  sql: Parameters<typeof createSystemModule>[0]["sql"];
  version: string;
}

/**
 * Raíz de composición: crea dependencias compartidas y monta cada módulo con su función create<X>Module,
 * en orden de dependencias. Es el único archivo que puede importar *.module.ts.
 */
export function createApp({ env, logger, db, sql, version }: AppDeps) {
  const clock = new SystemClock();
  const ids = new UuidGenerator();
  // Un único contexto de BD para todos los módulos: así una importación (academic) que crea usuarios (identity)
  // comparte una sola transacción.
  const dbContext = createDbContext(db);
  const audit = new DrizzleAuditTrail(dbContext);

  const system = createSystemModule({ sql, storageEndpoint: env.S3_ENDPOINT, clock, version });
  const identity = createIdentityModule({
    db,
    dbContext,
    clock,
    ids,
    audit,
    auth: {
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [env.WEB_ORIGIN],
      production: env.NODE_ENV === "production",
      trustedProxies: env.TRUSTED_PROXIES,
    },
  });

  const institutions = createInstitutionsModule({ dbContext, guards: identity.guards, audit, ids });

  // Lo que el módulo académico necesita de identidad (matrículas, docentes, alumnos y altas por importación).
  const toDirectoryUser = (u: UserAccount): DirectoryUser => ({
    id: u.id,
    username: u.username,
    displayUsername: u.displayUsername,
    fullName: u.fullName,
    role: u.role,
    active: u.active,
  });
  const directory: UserDirectory = {
    findByIds: async (institutionId, userIds) =>
      (await identity.api.findUsersByIds(institutionId, userIds)).map(toDirectoryUser),
    findByUsername: async (institutionId, username) => {
      const user = await identity.api.findUserByUsername(institutionId, username);
      return user ? toDirectoryUser(user) : null;
    },
    findByUsernames: async (institutionId, usernames) =>
      (await identity.api.findUsersByUsernames(institutionId, usernames)).map(toDirectoryUser),
    takenUsernames: async (usernames) => new Set(await identity.api.existingUsernames(usernames)),
    normalizeUsername,
    provision: async (actor, input) => (await identity.api.createUser.execute(actor, input)).credential,
  };
  const academic = createAcademicModule({ dbContext, guards: identity.guards, audit, ids, directory });

  const app = createRouter();
  app.use("*", requestId());
  app.use("*", secureHeaders());
  app.use("/api/*", cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use("*", requestLogger(logger));
  // Mutaciones solo desde la web propia (defensa en profundidad contra CSRF, además de SameSite y CORS).
  app.use("/api/*", originGuard(env.WEB_ORIGIN));
  // Tamaño máximo del cuerpo: 5 MB para importaciones y 64 KB para el resto.
  const tooLarge = (c: Context) =>
    c.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "La solicitud es demasiado grande." } }, 413);
  const importLimit = bodyLimit({ maxSize: 5 * 1024 * 1024, onError: tooLarge });
  const defaultLimit = bodyLimit({ maxSize: 64 * 1024, onError: tooLarge });
  app.use("/api/*", (c: Context, next: Next) =>
    c.req.path === "/api/v1/imports" ? importLimit(c, next) : defaultLimit(c, next),
  );
  // Respuestas con datos personales y contraseñas temporales: que no queden en cachés del navegador o de proxies.
  app.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // Solo se exponen los endpoints de Better Auth que usa ZYNEX; el resto (cambio de correo, de contraseña o de datos)
  // pasaría por alto las reglas y la bitácora de los casos de uso.
  app.post("/api/auth/sign-in/username", identity.signInHandler);
  app.post("/api/auth/sign-out", (c) => identity.authHandler(c.req.raw));
  app.get("/api/auth/get-session", (c) => identity.authHandler(c.req.raw));
  app.route("/api/v1", system.router);
  app.route("/api/v1", identity.router);
  app.route("/api/v1", institutions.router);
  app.route("/api/v1", academic.router);

  app.doc31("/api/v1/openapi.json", {
    openapi: "3.1.0",
    info: { title: "ZYNEX Académico API", version, description: "API de gestión y seguimiento académico." },
  });

  app.notFound(notFoundHandler);
  app.onError(createErrorHandler(logger));
  return app;
}
