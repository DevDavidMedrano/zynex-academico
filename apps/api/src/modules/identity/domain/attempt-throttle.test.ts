import { describe, expect, it } from "vitest";
import { afterFailure, isLocked } from "./attempt-throttle";

const now = new Date("2026-12-15T10:00:00Z");

describe("bloqueo por cuenta", () => {
  it("no bloquea antes del 5.º fallo; bloquea 1 min al 5.º y 15 min desde el 10.º", () => {
    let state = null;
    for (let i = 0; i < 4; i++) state = afterFailure(state, now);
    expect(isLocked(state, now)).toBe(false);
    state = afterFailure(state, now);
    expect(isLocked(state, now)).toBe(true);
    expect(isLocked(state, new Date(now.getTime() + 61_000))).toBe(false);
    for (let i = 0; i < 5; i++) state = afterFailure(state, now);
    expect(state?.failures).toBe(10);
    expect(isLocked(state, new Date(now.getTime() + 14 * 60_000))).toBe(true);
  });
});
