import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ChangePasswordBody, MeSchema } from "@zynex/contracts";
import { ApiRequestError, apiGet, apiSend, toApiError } from "@/lib/api-client";

export const authKeys = {
  me: ["me"] as const,
};

/** Sesión actual. Un 401 significa «sin sesión»: no se reintenta. */
export const meQueryOptions = queryOptions({
  queryKey: authKeys.me,
  queryFn: ({ signal }) => apiGet("/api/v1/me", MeSchema, { signal }),
  staleTime: 5 * 60_000,
  retry: false,
});

export function useMe() {
  return useQuery(meQueryOptions);
}

const INVALID_CREDENTIALS = "Matrícula o contraseña incorrectas.";
const TOO_MANY_ATTEMPTS = "Demasiados intentos. Espera un minuto.";

export interface SignInInput {
  username: string;
  password: string;
  /** Solo si el usuario lo pide: en computadoras compartidas la sesión no debe sobrevivir al navegador. */
  rememberMe: boolean;
}

/** Inicio de sesión con matrícula (plugin `username` de Better Auth), sin su cliente: fetch directo. */
async function signIn(input: SignInInput): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/auth/sign-in/username", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }
  if (response.ok) return;
  const error = await toApiError(response);
  if (response.status === 401) throw new ApiRequestError(401, error.code, INVALID_CREDENTIALS);
  // El 429 puede venir de Better Auth o del bloqueo por cuenta (formato propio): se muestra su mensaje si trae uno.
  if (response.status === 429 && error.code === "UNEXPECTED_RESPONSE") {
    throw new ApiRequestError(429, "RATE_LIMITED", TOO_MANY_ATTEMPTS);
  }
  throw error;
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: signIn,
    // Una sesión nueva no debe ver datos en caché de la anterior.
    onSuccess: () => queryClient.clear(),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiSend("POST", "/api/auth/sign-out", {}),
    onSettled: () => queryClient.clear(),
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangePasswordBody) => apiSend("POST", "/api/v1/me/password", body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authKeys.me }),
  });
}
