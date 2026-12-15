import { type FilesDeps, PENDING_TTL_MS } from "./files.deps";

/**
 * Limpieza periódica (idempotente): borra las subidas que nunca se confirmaron (objeto temporal y fila).
 * La ejecuta el proceso de la API cada hora; al llegar pg-boss se moverá a un trabajo programado.
 */
export class PurgeStaleUploadsUseCase {
  constructor(private readonly d: Pick<FilesDeps, "files" | "storage" | "clock">) {}

  async execute(batch = 200): Promise<number> {
    const before = new Date(this.d.clock.now().getTime() - PENDING_TTL_MS);
    const stale = await this.d.files.findStalePending(before, batch);
    for (const f of stale) {
      await this.d.storage.delete(f.storageKey);
      await this.d.files.delete(f.institutionId, f.id);
    }
    return stale.length;
  }
}
