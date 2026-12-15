import type { Clock } from "../../../shared/kernel/clock";
import type { DependencyProbe } from "./ports/dependency-probe.port";

export interface DependencyStatus {
  ok: boolean;
  latencyMs: number;
}

export interface ReadinessReport {
  status: "ok" | "degraded";
  checks: Record<string, DependencyStatus>;
}

const PROBE_TIMEOUT_MS = 2000;

/** Indica si la API puede atender peticiones: todas sus dependencias deben responder a tiempo. */
export class CheckReadinessUseCase {
  constructor(
    private readonly probes: readonly DependencyProbe[],
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<ReadinessReport> {
    const results = await Promise.all(this.probes.map((probe) => this.run(probe)));
    const checks = Object.fromEntries(results);
    const allOk = results.every(([, status]) => status.ok);
    return { status: allOk ? "ok" : "degraded", checks };
  }

  private async run(probe: DependencyProbe): Promise<[string, DependencyStatus]> {
    const start = this.clock.now().getTime();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), PROBE_TIMEOUT_MS);
    });
    try {
      await Promise.race([probe.check(), timeout]);
      return [probe.name, { ok: true, latencyMs: this.clock.now().getTime() - start }];
    } catch {
      return [probe.name, { ok: false, latencyMs: this.clock.now().getTime() - start }];
    } finally {
      clearTimeout(timer);
    }
  }
}
