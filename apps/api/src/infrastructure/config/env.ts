import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

/**
 * Carga `.env` en desarrollo (en producción las variables llegan del entorno).
 * Los scripts de pnpm corren con cwd = apps/api; el archivo vive en la raíz del monorepo.
 */
export function loadDotEnv(): void {
  if (process.env.NODE_ENV === "production") return;
  for (const candidate of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3080),
  WEB_ORIGIN: z.url(),
  DATABASE_URL: z.url(),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(8),
  S3_BUCKET: z.string().min(3),
  /**
   * Base por la que el navegador llega al almacenamiento, si no es S3_ENDPOINT (p. ej. `/s3` a través del proxy de la
   * web en Codespaces). Las URL firmadas se firman con S3_ENDPOINT y solo cambia su origen; el proxy debe reenviar
   * con el host de S3_ENDPOINT.
   */
  S3_PUBLIC_URL: z.string().default(""),
  BETTER_AUTH_SECRET: z.string().min(32, "Debe tener al menos 32 caracteres."),
  BETTER_AUTH_URL: z.url(),
  /** IPs de proxies de confianza separadas por comas (vacío en desarrollo). Solo de ellas se acepta X-Real-IP. */
  TRUSTED_PROXIES: z
    .string()
    .default("")
    .transform((v) =>
      v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
});

export type Env = z.infer<typeof EnvSchema>;

/** Valida la configuración al iniciar; si falta algo, termina con un mensaje claro (sin mostrar valores secretos). */
export function readEnv(): Env {
  loadDotEnv();
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
    console.error(`Configuración inválida. Revisa tu archivo .env (ver .env.example):\n${problems}`);
    process.exit(1);
  }
  return parsed.data;
}
