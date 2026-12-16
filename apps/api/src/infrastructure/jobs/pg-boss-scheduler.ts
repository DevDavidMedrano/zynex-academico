import { PgBoss } from "pg-boss";
import { EXAM_AUTO_SUBMIT_JOB } from "../../modules/exams";
import type { JobScheduler } from "../../shared/kernel/job-scheduler";
import type { Logger } from "../../shared/kernel/logger";

/** Nombres de trabajos (colas de pg-boss). */
export const JOBS = {
  /** Envía un intento de examen al llegar su fin (dato: attemptId, institutionId). */
  examAutoSubmit: EXAM_AUTO_SUBMIT_JOB,
  /** Barrido de respaldo cada minuto: envía cualquier intento vencido que no se haya enviado. */
  examSweep: "exam-sweep",
  /** Cada 5 min: anuncia actividades cuya publicación programada llegó y envía recordatorios de 24 h. */
  assignmentNotices: "assignment-notices",
} as const;

/** pg-boss sobre la misma base PostgreSQL (sin Redis). */
export async function startPgBoss(connectionString: string, logger: Logger): Promise<PgBoss> {
  const boss = new PgBoss({ connectionString, schema: "pgboss" });
  boss.on("error", (err: Error) => logger.error({ errorName: err.name }, "Error en trabajos programados"));
  await boss.start();
  for (const name of Object.values(JOBS)) {
    if (!(await boss.getQueue(name))) await boss.createQueue(name);
  }
  return boss;
}

export class PgBossScheduler implements JobScheduler {
  constructor(private readonly boss: PgBoss) {}

  async schedule(job: string, data: Record<string, unknown>, runAt: Date, singletonKey?: string): Promise<void> {
    await this.boss.send(job, data, { startAfter: runAt, singletonKey, retryLimit: 5 });
  }
}
