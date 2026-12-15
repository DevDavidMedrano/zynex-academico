import type { Sql } from "postgres";
import type { DependencyProbe } from "../application/ports/dependency-probe.port";

export class PostgresProbe implements DependencyProbe {
  readonly name = "database";

  constructor(private readonly sql: Sql) {}

  async check(): Promise<void> {
    await this.sql`select 1`;
  }
}
