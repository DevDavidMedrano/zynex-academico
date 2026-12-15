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

/** Cabeceras extra de una mutación (por ejemplo, `Idempotency-Key`). */
interface SendOptions {
  headers?: Record<string, string>;
}

export type HttpMethod = "POST" | "PUT" | "PATCH" | "DELETE";

const NETWORK_ERROR = new ApiRequestError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, { credentials: "include", ...init });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw NETWORK_ERROR;
  }
}

/** Convierte una respuesta fallida en `ApiRequestError` (formato propio o el de Better Auth `{ message, code }`). */
export async function toApiError(response: Response): Promise<ApiRequestError> {
  const json: unknown = await response.json().catch(() => null);
  const parsed = ApiErrorSchema.safeParse(json);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiRequestError(response.status, code, message, details);
  }
  if (json && typeof json === "object" && "message" in json && typeof json.message === "string") {
    const code = "code" in json && typeof json.code === "string" ? json.code : "UNKNOWN";
    return new ApiRequestError(response.status, code, json.message);
  }
  return new ApiRequestError(response.status, "UNEXPECTED_RESPONSE", "Respuesta inesperada del servidor.");
}

/** GET tipado y validado con el esquema de `@zynex/contracts`. Las cookies de sesión viajan siempre. */
export async function apiGet<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, { headers: { Accept: "application/json" }, signal: options.signal });
  if (response.ok || options.acceptStatuses?.includes(response.status)) {
    const json: unknown = await response.json().catch(() => null);
    return schema.parse(json);
  }
  throw await toApiError(response);
}

/**
 * POST/PUT/PATCH/DELETE con cuerpo JSON. Si se pasa `schema`, valida la respuesta;
 * sin esquema (por ejemplo, 204) devuelve `undefined`.
 */
export function apiSend<T>(
  method: HttpMethod,
  path: string,
  body: unknown,
  schema: z.ZodType<T>,
  options?: SendOptions,
): Promise<T>;
export function apiSend(method: HttpMethod, path: string, body?: unknown): Promise<void>;
export async function apiSend<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  schema?: z.ZodType<T>,
  options: SendOptions = {},
): Promise<T | undefined> {
  const response = await send(path, {
    method,
    headers: {
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await toApiError(response);
  if (!schema) return undefined;
  const json: unknown = await response.json().catch(() => null);
  return schema.parse(json);
}

/** Mensaje para el usuario a partir de cualquier error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  return "Ocurrió un error inesperado. Intenta de nuevo.";
}

export function isApiError(error: unknown, status: number, code?: string): error is ApiRequestError {
  return error instanceof ApiRequestError && error.status === status && (code === undefined || error.code === code);
}
