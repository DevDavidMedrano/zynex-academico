/**
 * Trabajos programados (AGENTS §17: envío automático de exámenes, publicación programada…). Los manejadores deben ser
 * idempotentes: un trabajo puede ejecutarse más de una vez.
 */
export interface JobScheduler {
  /** Programa `job` para `runAt`. Con `singletonKey`, un mismo trabajo no se duplica. */
  schedule(job: string, data: Record<string, unknown>, runAt: Date, singletonKey?: string): Promise<void>;
}
