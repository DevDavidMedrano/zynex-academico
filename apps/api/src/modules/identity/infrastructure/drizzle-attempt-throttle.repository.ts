import { eq } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { attemptThrottles } from "../../../infrastructure/db/schema";
import type { AttemptThrottleRepository } from "../application/ports/attempt-throttle.repository.port";
import type { AttemptState } from "../domain/attempt-throttle";

export class DrizzleAttemptThrottleRepository implements AttemptThrottleRepository {
  constructor(private readonly ctx: DbContext) {}

  async get(key: string) {
    const [row] = await this.ctx.executor().select().from(attemptThrottles).where(eq(attemptThrottles.key, key));
    return row ? { failures: row.failures, lockedUntil: row.lockedUntil } : null;
  }

  async save(key: string, state: AttemptState) {
    await this.ctx
      .executor()
      .insert(attemptThrottles)
      .values({ key, ...state })
      .onConflictDoUpdate({ target: attemptThrottles.key, set: { ...state, updatedAt: new Date() } });
  }

  async reset(key: string) {
    await this.ctx.executor().delete(attemptThrottles).where(eq(attemptThrottles.key, key));
  }
}
