import type { JobScheduler } from "../../shared/kernel/job-scheduler";

/** Para pruebas y procesos sin trabajos: no programa nada (la comprobación al leer el intento cubre el envío). */
export class NoopScheduler implements JobScheduler {
  async schedule(): Promise<void> {}
}
