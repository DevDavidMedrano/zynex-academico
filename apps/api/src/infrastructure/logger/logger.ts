import { pino } from "pino";

/** Logs estructurados en JSON (cumple la interfaz `Logger` de shared/kernel). Sin contraseñas, tokens ni datos personales. */
export function createLogger(level: string) {
  return pino({
    level,
    base: { service: "zynex-api" },
    redact: { paths: ["*.password", "*.token", "*.authorization", "*.cookie"], censor: "[oculto]" },
  });
}
