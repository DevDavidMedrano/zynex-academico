import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import es from "zod/v4/locales/es.js";
import { router } from "./app/router";
import { authKeys } from "./features/auth/api/auth-api";
import { ApiRequestError, isApiError } from "./lib/api-client";
import "./styles/globals.css";

// Mensajes de validación de Zod en español para los esquemas compartidos sin mensaje propio.
z.config(es());

/**
 * Sesión vencida (401) → inicio de sesión; contraseña temporal pendiente → cambio obligatorio.
 * En /login el 401 es «credenciales incorrectas» y se muestra en el formulario.
 */
function onApiError(error: unknown) {
  const path = router.state.location.pathname;
  if (isApiError(error, 401) && path !== "/login") {
    queryClient.clear();
    void router.navigate({ to: "/login" });
  } else if (isApiError(error, 403, "PASSWORD_CHANGE_REQUIRED") && path !== "/cambiar-contrasena") {
    void queryClient.invalidateQueries({ queryKey: authKeys.me });
    void router.navigate({ to: "/cambiar-contrasena" });
  }
}

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onApiError }),
  mutationCache: new MutationCache({ onError: onApiError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Los errores 4xx no mejoran al reintentar.
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500),
    },
  },
});

const root = document.getElementById("root");
if (!root) throw new Error("No se encontró el elemento #root");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} context={{ queryClient }} />
    </QueryClientProvider>
  </StrictMode>,
);
