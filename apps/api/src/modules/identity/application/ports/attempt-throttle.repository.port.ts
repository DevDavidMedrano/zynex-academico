import type { AttemptState } from "../../domain/attempt-throttle";

export interface AttemptThrottleRepository {
  get(key: string): Promise<AttemptState | null>;
  save(key: string, state: AttemptState): Promise<void>;
  reset(key: string): Promise<void>;
}
