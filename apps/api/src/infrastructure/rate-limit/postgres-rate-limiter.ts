import { sql } from "drizzle-orm";
import type { Clock } from "../../shared/kernel/clock";
import { RateLimitedError } from "../../shared/kernel/domain-error";
import type { RateLimiter } from "../../shared/kernel/rate-limiter";
import type { DbContext } from "../db/db-context";
import { rateLimits } from "../db/schema";

/** Ventana fija en PostgreSQL (un solo UPSERT atómico; sin Redis). */
export class PostgresRateLimiter implements RateLimiter {
  constructor(
    private readonly ctx: DbContext,
    private readonly clock: Clock,
  ) {}

  async consume(key: string, limit: number, windowSeconds: number): Promise<void> {
    const now = this.clock.now();
    const windowStart = new Date(Math.floor(now.getTime() / (windowSeconds * 1000)) * windowSeconds * 1000);
    const [row] = await this.ctx
      .executor()
      .insert(rateLimits)
      .values({ key, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: rateLimits.key,
        // Misma ventana → suma; ventana nueva → reinicia en 1 (`excluded` = la fila que se intentó insertar).
        set: {
          count: sql`case when ${rateLimits.windowStart} = excluded.window_start then ${rateLimits.count} + 1 else 1 end`,
          windowStart: sql`excluded.window_start`,
        },
      })
      .returning({ count: rateLimits.count });
    if ((row?.count ?? 0) > limit) {
      throw new RateLimitedError("Demasiadas solicitudes seguidas. Espera un momento e inténtalo de nuevo.");
    }
  }
}
