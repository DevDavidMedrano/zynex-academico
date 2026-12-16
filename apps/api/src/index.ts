import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { APP_VERSION } from "./infrastructure/config/version";
import { createDatabase } from "./infrastructure/db/client";
import { JOBS, PgBossScheduler, startPgBoss } from "./infrastructure/jobs/pg-boss-scheduler";
import { createLogger } from "./infrastructure/logger/logger";

const env = readEnv();
const logger = createLogger(env.LOG_LEVEL);
const { sql, db } = createDatabase(env.DATABASE_URL);

// Trabajos programados con pg-boss sobre la misma base (AGENTS §17): envío automático de exámenes y barrido de respaldo.
const boss = await startPgBoss(env.DATABASE_URL, logger);
const app = createApp({ env, logger, db, sql, version: APP_VERSION, jobs: new PgBossScheduler(boss) });
await boss.work<{ attemptId: string; institutionId: string }>(JOBS.examAutoSubmit, async (jobs) => {
  for (const job of jobs) await app.jobs.examAutoSubmit(job.data.institutionId, job.data.attemptId);
});
await boss.work(JOBS.examSweep, async () => {
  const sent = await app.jobs.examSweep();
  if (sent > 0) logger.info({ sent }, "Exámenes vencidos enviados por el barrido");
});
await boss.schedule(JOBS.examSweep, "* * * * *");
await boss.work(JOBS.assignmentNotices, async () => {
  const r = await app.jobs.assignmentNotices();
  if (r.announced + r.reminded > 0) logger.info(r, "Avisos de actividades enviados");
  if (r.failed > 0) logger.error({ failed: r.failed }, "Algunas actividades no se pudieron anunciar o recordar");
});
await boss.schedule(JOBS.assignmentNotices, "*/5 * * * *");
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
  await boss.stop({ graceful: true, timeout: 5000 });
  await sql.end({ timeout: 5 });
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
