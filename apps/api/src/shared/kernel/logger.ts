/** Abstracción mínima de logging: aplicación y presentación dependen de esto, no de pino. */
export interface Logger {
  info(fields: object, message?: string): void;
  warn(fields: object, message?: string): void;
  error(fields: object, message?: string): void;
}
