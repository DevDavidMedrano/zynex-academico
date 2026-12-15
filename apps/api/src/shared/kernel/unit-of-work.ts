/**
 * Ejecuta un conjunto de operaciones de forma atómica: o se guardan todas o ninguna.
 * Los repositorios que se usan dentro de `run` participan automáticamente en la misma transacción.
 */
export interface UnitOfWork {
  run<T>(work: () => Promise<T>): Promise<T>;
}
