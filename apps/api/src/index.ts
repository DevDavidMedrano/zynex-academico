import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { APP_VERSION } from "./infrastructure/config/version";
import { createDatabase } from "./infrastructure/db/client";
import { createLogger } from "./infrastructure/logger/logger";

const env = readEnv();
const logger = createLogger(env.LOG_LEVEL);
const { sql, db } = createDatabase(env.DATABASE_URL);

const app = createApp({ env, logger, db, sql, version: APP_VERSION });
// Limpieza horaria de subidas sin confirmar (idempotente; un fallo solo se registra).
const HOUR = 60 * 60 * 1000;
const purgeTimer = setInterval(() => {
  app.maintenance
    .purgeStaleUploads()
    .then((n) => n > 0 && logger.info({ purged: n }, "Subidas sin confirmar eliminadas"))
    .catch((err: Error) => logger.error({ errorName: err.name }, "Falló la limpieza de subidas"));
}, HOUR);
purgeTimer.unref();

const server = serve({ fetch: app.fetch, port: env.API_PORT }, (info) => {
  logger.info({ port: info.port, version: APP_VERSION }, `API lista en http://localhost:${info.port}/api/v1/health`);
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Cerrando la API");
  server.close();
  await sql.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
