import { ApiErrorSchema } from "@zynex/contracts";
import type { z } from "zod";

/** Error de la API con el formato común `{ error: { code, message, details } }`. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

interface RequestOptions {
  /** Códigos distintos de 2xx que traen un cuerpo válido (por ejemplo, 503 en /ready). */
  acceptStatuses?: readonly number[];
  signal?: AbortSignal;
}

/** GET tipado y validado con el esquema de `@zynex/contracts`. Las cookies de sesión viajan siempre. */
export async function apiGet<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: "include",
      headers: { Accept: "application/json" },
      signal: options.signal,
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }
  const json: unknown = await response.json().catch(() => null);
  if (response.ok || options.acceptStatuses?.includes(response.status)) {
    return schema.parse(json);
  }
  const parsed = ApiErrorSchema.safeParse(json);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    throw new ApiRequestError(response.status, code, message, details);
  }
  throw new ApiRequestError(response.status, "UNEXPECTED_RESPONSE", "Respuesta inesperada del servidor.");
}
