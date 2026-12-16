import { ApiRequestError, toApiError } from "./api-client";

/** Nombre del archivo desde `Content-Disposition` (`filename*=UTF-8''…` o `filename="…"`). */
function fileNameFrom(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return fallback;
    }
  }
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? fallback;
}

/**
 * Descarga un archivo generado por la API (CSV) con la cookie de sesión. Se usa `fetch` → blob en lugar de un enlace
 * directo para poder mostrar el error del servidor (403, 404…) sin salir de la pantalla.
 */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "include", headers: { Accept: "text/csv" } });
  } catch {
    throw new ApiRequestError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }
  if (!response.ok) throw await toApiError(response);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameFrom(response.headers.get("content-disposition"), fallbackName);
  document.body.append(a);
  a.click();
  a.remove();
  // Se libera después de que el navegador tome el archivo.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Arma `?a=1&b=2` omitiendo valores vacíos. */
export function searchString(params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]));
  const text = new URLSearchParams(entries).toString();
  return text ? `?${text}` : "";
}
