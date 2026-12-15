import type { StoredFile } from "../stored-file";

export interface FileRepository {
  insert(file: StoredFile): Promise<void>;
  findById(institutionId: string, id: string): Promise<StoredFile | null>;
  findByIds(institutionId: string, ids: readonly string[]): Promise<StoredFile[]>;
  markReady(institutionId: string, id: string, sizeBytes: number, storageKey: string): Promise<void>;
  countPending(institutionId: string, ownerId: string): Promise<number>;
  /** Subidas sin confirmar creadas antes de `before` (de cualquier escuela), para limpiarlas. */
  findStalePending(before: Date, limit: number): Promise<StoredFile[]>;
  delete(institutionId: string, id: string): Promise<void>;
}
