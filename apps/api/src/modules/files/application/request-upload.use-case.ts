import type { Actor } from "../../../shared/kernel/actor";
import { RateLimitedError } from "../../../shared/kernel/domain-error";
import { assertUploadAllowed, mimeTypeOf, sanitizeFileName } from "../domain/file-rules";
import { type FilesDeps, incomingKey, MAX_PENDING_UPLOADS, UPLOAD_URL_SECONDS, UPLOADS_PER_MINUTE } from "./files.deps";

/**
 * Emite una URL firmada de corta duración para subir un archivo a una llave temporal; queda «pendiente» hasta que el
 * servidor la verifique. Limitado por usuario (frecuencia y subidas pendientes a la vez).
 */
export class RequestUploadUseCase {
  constructor(private readonly d: FilesDeps) {}

  async execute(actor: Actor, input: { name: string; sizeBytes: number; contentType?: string }) {
    await this.d.rateLimiter.consume(`upload:${actor.userId}`, UPLOADS_PER_MINUTE, 60);
    if ((await this.d.files.countPending(actor.institutionId, actor.userId)) >= MAX_PENDING_UPLOADS) {
      throw new RateLimitedError("Tienes demasiadas subidas sin terminar. Espera a que terminen o intenta más tarde.");
    }
    const limits = await this.d.limits.get(actor);
    const name = sanitizeFileName(input.name);
    const extension = assertUploadAllowed(name, input.sizeBytes, limits);
    // El tipo lo decide el servidor por la extensión: el del cliente se ignora.
    const contentType = mimeTypeOf(extension);
    const now = this.d.clock.now();
    const id = this.d.ids.next();
    const storageKey = incomingKey(actor.institutionId, id);
    await this.d.files.insert({
      id,
      institutionId: actor.institutionId,
      ownerId: actor.userId,
      status: "pending",
      storageKey,
      originalName: name,
      extension,
      contentType,
      sizeBytes: input.sizeBytes,
      createdAt: now,
    });
    const { url, headers } = await this.d.storage.presignUpload(
      storageKey,
      { contentType, fileName: name, sizeBytes: input.sizeBytes },
      UPLOAD_URL_SECONDS,
    );
    const expiresAt = new Date(now.getTime() + UPLOAD_URL_SECONDS * 1000).toISOString();
    return { fileId: id, uploadUrl: url, headers, expiresAt };
  }
}
