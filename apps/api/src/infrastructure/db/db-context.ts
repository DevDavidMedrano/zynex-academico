import { AsyncLocalStorage } from "node:async_hooks";
import type { UnitOfWork } from "../../shared/kernel/unit-of-work";
import type { Database } from "./client";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbExecutor = Database | Transaction;

/**
 * Contexto de base de datos con transacciones implícitas: dentro de `uow.run(...)` todos los repositorios usan la misma
 * transacción (AsyncLocalStorage), sin que los casos de uso sepan de Drizzle.
 */
export function createDbContext(db: Database) {
  const storage = new AsyncLocalStorage<Transaction>();

  const executor = (): DbExecutor => storage.getStore() ?? db;

  const uow: UnitOfWork = {
    run(work) {
      if (storage.getStore()) return work();
      return db.transaction((tx) => storage.run(tx, work));
    },
  };

  return { executor, uow };
}

export type DbContext = ReturnType<typeof createDbContext>;
