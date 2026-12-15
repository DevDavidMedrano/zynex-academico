import { type FileInfo, FileInfoSchema, UploadTicketSchema } from "@zynex/contracts";
import { ApiRequestError, apiSend } from "@/lib/api-client";

export interface UploadLimits {
  allowedFormats: string[];
  maxFileMb: number;
}

const MB = 1024 * 1024;

export const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

/**
 * Revisión previa en el navegador con la configuración de la escuela (ahorra subidas inútiles).
 * El servidor vuelve a validar extensión, tamaño y firma real del archivo.
 */
export function precheckFile(file: File, limits: UploadLimits): string | null {
  const ext = extensionOf(file.name);
  if (!ext || !limits.allowedFormats.includes(ext)) {
    return `El formato «.${ext || "?"}» no está permitido. Usa: ${limits.allowedFormats.join(", ")}.`;
  }
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > limits.maxFileMb * MB) return `El archivo supera el máximo de ${limits.maxFileMb} MB.`;
  return null;
}

/** PUT directo al almacenamiento con la URL firmada (sin cookies), reportando el avance. */
function putWithProgress(
  url: string,
  headers: Record<string, string>,
  file: File,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiRequestError(xhr.status, "UPLOAD_FAILED", "No se pudo subir el archivo. Intenta de nuevo."));
    xhr.onerror = () =>
      reject(new ApiRequestError(0, "NETWORK_ERROR", "Se perdió la conexión al subir el archivo. Intenta de nuevo."));
    xhr.onabort = () => reject(new DOMException("Subida cancelada", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

/** Flujo completo: pedir URL firmada → subir → confirmar (el servidor verifica el contenido real). */
export async function uploadFile(
  file: File,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<FileInfo> {
  const ticket = await apiSend(
    "POST",
    "/api/v1/files/uploads",
    { name: file.name, sizeBytes: file.size, contentType: file.type || "application/octet-stream" },
    UploadTicketSchema,
  );
  await putWithProgress(ticket.uploadUrl, ticket.headers, file, onProgress, signal);
  return apiSend("POST", `/api/v1/files/${ticket.fileId}/confirm`, undefined, FileInfoSchema);
}
