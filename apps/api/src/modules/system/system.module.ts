import type { Sql } from "postgres";
import type { Clock } from "../../shared/kernel/clock";
import { CheckReadinessUseCase } from "./application/check-readiness.use-case";
import { PostgresProbe } from "./infrastructure/postgres.probe";
import { StorageEndpointProbe } from "./infrastructure/storage-endpoint.probe";
import { createSystemRoutes } from "./presentation/system.routes";

export interface SystemModuleDeps {
  sql: Sql;
  storageEndpoint: string;
  clock: Clock;
  version: string;
}

/**
 * Composición del módulo: construye adaptadores y casos de uso, y devuelve su router.
 * Solo app.ts puede importar archivos *.module.ts (regla de dependency-cruiser).
 */
export function createSystemModule({ sql, storageEndpoint, clock, version }: SystemModuleDeps) {
  const checkReadiness = new CheckReadinessUseCase(
    [new PostgresProbe(sql), new StorageEndpointProbe(storageEndpoint)],
    clock,
  );
  return { router: createSystemRoutes({ checkReadiness, clock, version }) };
}
