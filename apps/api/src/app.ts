import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import type { Sql } from "postgres";
import { SystemClock } from "./infrastructure/clock/system-clock";
import type { Env } from "./infrastructure/config/env";
import { createSystemModule } from "./modules/system/system.module";
import { createRouter } from "./presentation/http/create-router";
import { createErrorHandler, notFoundHandler } from "./presentation/http/error-handler";
import { requestLogger } from "./presentation/http/request-logger";
import type { Logger } from "./shared/kernel/logger";

export interface AppDeps {
  env: Env;
  logger: Logger;
  sql: Sql;
  version: string;
}

/**
 * Raíz de composición: crea dependencias compartidas y monta cada módulo con su función create<X>Module,
 * en orden de dependencias. Es el único archivo que puede importar *.module.ts.
 */
export function createApp({ env, logger, sql, version }: AppDeps) {
  const clock = new SystemClock();
  const system = createSystemModule({ sql, storageEndpoint: env.S3_ENDPOINT, clock, version });

  const app = createRouter();
  app.use("*", requestId());
  app.use("*", secureHeaders());
  app.use("/api/*", cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use("*", requestLogger(logger));

  app.route("/api/v1", system.router);

  app.doc31("/api/v1/openapi.json", {
    openapi: "3.1.0",
    info: { title: "ZYNEX Académico API", version, description: "API de gestión y seguimiento académico." },
  });

  app.notFound(notFoundHandler);
  app.onError(createErrorHandler(logger));
  return app;
}
