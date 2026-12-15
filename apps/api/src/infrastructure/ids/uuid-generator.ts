import { randomUUID } from "node:crypto";
import type { IdGenerator } from "../../shared/kernel/id-generator";

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
