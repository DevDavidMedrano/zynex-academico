import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { assertUploadedFileValid, SIGNATURE_BYTES } from "../domain/file-rules";
import { FileRejectedError } from "../domain/files.errors";
import { type FilesDeps, finalKey, UPLOADS_PER_MINUTE } from "./files.deps";
import { type FileInfoDto, toFileInfo } from "./stored-file";

/**
 * Verifica en el servidor que el archivo subido existe, su tamaño real y su tipo real; si no, lo borra.
 * Si es válido lo mueve a su llave definitiva: la URL de subida (aún vigente) ya no puede reemplazar su contenido.
 */
export class ConfirmUploadUseCase {
  constructor(private readonly d: FilesDeps) {}

  async execute(actor: Actor, fileId: string): Promise<FileInfoDto> {
    await this.d.rateLimiter.consume(`confirm:${actor.userId}`, UPLOADS_PER_MINUTE * 2, 60);
    const file = await this.d.files.findById(actor.institutionId, fileId);
    if (!file || file.ownerId !== actor.userId) throw new NotFoundError("Archivo no encontrado.");
    if (file.status === "ready") return toFileInfo(file);

    const size = await this.d.storage.size(file.storageKey);
    if (size === null) throw new FileRejectedError("El archivo no se subió. Intenta de nuevo.");
    try {
      const head = await this.d.storage.readHead(file.storageKey, SIGNATURE_BYTES);
      assertUploadedFileValid(file.extension, head, size, await this.d.limits.get(actor));
    } catch (error) {
      await this.d.storage.delete(file.storageKey);
      await this.d.files.delete(actor.institutionId, file.id);
      throw error;
    }
    const target = finalKey(actor.institutionId, file.createdAt.getUTCFullYear(), file.id);
    await this.d.storage.promote(file.storageKey, target, {
      contentType: file.contentType,
      fileName: file.originalName,
    });
    await this.d.files.markReady(actor.institutionId, file.id, size, target);
    return toFileInfo({ ...file, status: "ready", sizeBytes: size, storageKey: target });
  }
}
