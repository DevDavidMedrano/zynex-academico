import { randomInt } from "node:crypto";
import type { Randomizer } from "../../shared/kernel/randomizer";

/** Fisher–Yates con números aleatorios criptográficos (el orden no se puede predecir desde el cliente). */
export class CryptoRandomizer implements Randomizer {
  shuffle<T>(items: readonly T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [out[i], out[j]] = [out[j] as T, out[i] as T];
    }
    return out;
  }
}
