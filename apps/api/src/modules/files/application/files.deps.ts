import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { RateLimiter } from "../../../shared/kernel/rate-limiter";
import type { FileRepository } from "./ports/file.repository.port";
import type { FileStorage } from "./ports/file-storage.port";
import type { UploadLimitsProvider } from "./ports/upload-limits.port";

export interface FilesDeps {
  files: FileRepository;
  storage: FileStorage;
  limits: UploadLimitsProvider;
  clock: Clock;
  ids: IdGenerator;
  rateLimiter: RateLimiter;
}

export const UPLOAD_URL_SECONDS = 5 * 60;
export const DOWNLOAD_URL_SECONDS = 5 * 60;
/** Por usuario: subidas por minuto y subidas pendientes (sin confirmar) a la vez. */
export const UPLOADS_PER_MINUTE = 30;
export const MAX_PENDING_UPLOADS = 20;
/** Una subida sin confirmar después de esto se borra (objeto y fila). */
export const PENDING_TTL_MS = 60 * 60 * 1000;

/** Llave temporal (la que recibe el PUT) y definitiva (tras verificar). Sin el nombre original. */
export const incomingKey = (institutionId: string, id: string) => `${institutionId}/incoming/${id}`;
export const finalKey = (institutionId: string, year: number, id: string) => `${institutionId}/${year}/${id}`;
