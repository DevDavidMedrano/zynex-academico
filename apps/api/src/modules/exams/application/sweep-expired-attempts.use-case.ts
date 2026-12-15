import type { Logger } from "../../../shared/kernel/logger";
import type { AutoSubmitUseCase } from "./auto-submit.use-case";
import type { ExamsDeps } from "./exams.deps";

/**
 * Barrido de respaldo (cada minuto): envía los intentos vencidos sin enviar por si un trabajo programado se perdió.
 * Un intento que falla no detiene a los demás.
 */
export class SweepExpiredAttemptsUseCase {
  constructor(
    private readonly d: Pick<ExamsDeps, "attempts" | "clock">,
    private readonly autoSubmit: AutoSubmitUseCase,
    private readonly logger: Logger,
  ) {}

  async execute(): Promise<number> {
    const expired = await this.d.attempts.findExpiredOpen(this.d.clock.now(), 100);
    let sent = 0;
    for (const a of expired) {
      try {
        if (await this.autoSubmit.execute(a.institutionId, a.id)) sent++;
      } catch (err) {
        this.logger.error({ attemptId: a.id, errorName: (err as Error).name }, "No se pudo enviar un intento vencido");
      }
    }
    return sent;
  }
}
