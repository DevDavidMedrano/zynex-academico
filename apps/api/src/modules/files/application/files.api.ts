import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { FileRejectedError } from "../domain/files.errors";
import { DOWNLOAD_URL_SECONDS, type FilesDeps } from "./files.deps";
import { type FileInfoDto, toFileInfo } from "./stored-file";

/**
 * Operaciones de archivos para otros módulos. La autorización de descarga la decide el módulo dueño del contexto
 * (entregas, actividades) antes de llamar a `downloadUrl`.
 */
export class FilesApi {
  constructor(private readonly d: Pick<FilesDeps, "files" | "storage" | "clock">) {}

  /** Archivos propios ya verificados (para adjuntarlos a un borrador, una entrega o una actividad). */
  async assertOwnReadyFiles(actor: Actor, ids: readonly string[]): Promise<FileInfoDto[]> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return [];
    const found = await this.d.files.findByIds(actor.institutionId, unique);
    const ok = found.filter((f) => f.ownerId === actor.userId && f.status === "ready");
    if (ok.length !== unique.length) throw new FileRejectedError("Algún archivo no existe o no terminó de subirse.");
    return unique.map((id) => toFileInfo(ok.find((f) => f.id === id) as (typeof ok)[number]));
  }

  async infoByIds(institutionId: string, ids: readonly string[]): Promise<Map<string, FileInfoDto>> {
    const found = await this.d.files.findByIds(institutionId, [...new Set(ids)]);
    return new Map(found.map((f) => [f.id, toFileInfo(f)]));
  }

  async downloadUrl(institutionId: string, fileId: string): Promise<{ url: string; expiresAt: string }> {
    const file = await this.d.files.findById(institutionId, fileId);
    if (file?.status !== "ready") throw new NotFoundError("Archivo no encontrado.");
    const url = await this.d.storage.presignDownload(
      file.storageKey,
      file.originalName,
      file.contentType,
      DOWNLOAD_URL_SECONDS,
    );
    const expiresAt = new Date(this.d.clock.now().getTime() + DOWNLOAD_URL_SECONDS * 1000).toISOString();
    return { url, expiresAt };
  }
}
