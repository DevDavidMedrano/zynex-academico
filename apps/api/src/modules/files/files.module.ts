import type { S3Client } from "@aws-sdk/client-s3";
import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { RateLimiter } from "../../shared/kernel/rate-limiter";
import { ConfirmUploadUseCase } from "./application/confirm-upload.use-case";
import { FilesApi } from "./application/files.api";
import type { UploadLimitsProvider } from "./application/ports/upload-limits.port";
import { PurgeStaleUploadsUseCase } from "./application/purge-stale-uploads.use-case";
import { RequestUploadUseCase } from "./application/request-upload.use-case";
import { DrizzleFileRepository } from "./infrastructure/drizzle-file.repository";
import { S3FileStorage } from "./infrastructure/s3-file-storage";
import { createFilesRoutes } from "./presentation/files.routes";

export interface FilesModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  s3: S3Client;
  bucket: string;
  publicUrl?: { internal: string; public: string };
  limits: UploadLimitsProvider;
  clock: Clock;
  ids: IdGenerator;
  rateLimiter: RateLimiter;
}

/** Archivos privados en S3: subida con URL firmada, verificación en el servidor y descarga temporal. */
export function createFilesModule({
  dbContext,
  guards,
  s3,
  bucket,
  publicUrl,
  limits,
  clock,
  ids,
  rateLimiter,
}: FilesModuleDeps) {
  const deps = {
    files: new DrizzleFileRepository(dbContext),
    storage: new S3FileStorage(s3, bucket, publicUrl),
    limits,
    clock,
    ids,
    rateLimiter,
  };
  const router = createFilesRoutes({
    guards,
    requestUpload: new RequestUploadUseCase(deps),
    confirmUpload: new ConfirmUploadUseCase(deps),
  });
  const purge = new PurgeStaleUploadsUseCase(deps);
  return { router, api: new FilesApi(deps), purgeStaleUploads: () => purge.execute() };
}
