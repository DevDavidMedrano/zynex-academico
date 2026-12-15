import { and, count, eq, inArray, lt } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { files } from "../../../infrastructure/db/schema";
import type { FileRepository } from "../application/ports/file.repository.port";
import type { StoredFile } from "../application/stored-file";

const toFile = (r: typeof files.$inferSelect): StoredFile => ({ ...r });

export class DrizzleFileRepository implements FileRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async insert(file: StoredFile) {
    await this.db.insert(files).values(file);
  }

  async findById(institutionId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(files)
      .where(and(eq(files.institutionId, institutionId), eq(files.id, id)));
    return row ? toFile(row) : null;
  }

  async findByIds(institutionId: string, ids: readonly string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(files)
      .where(and(eq(files.institutionId, institutionId), inArray(files.id, [...ids])));
    return rows.map(toFile);
  }

  async countPending(institutionId: string, ownerId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(files)
      .where(and(eq(files.institutionId, institutionId), eq(files.ownerId, ownerId), eq(files.status, "pending")));
    return row?.n ?? 0;
  }

  async findStalePending(before: Date, limit: number) {
    const rows = await this.db
      .select()
      .from(files)
      .where(and(eq(files.status, "pending"), lt(files.createdAt, before)))
      .limit(limit);
    return rows.map(toFile);
  }

  async markReady(institutionId: string, id: string, sizeBytes: number, storageKey: string) {
    await this.db
      .update(files)
      .set({ status: "ready", sizeBytes, storageKey })
      .where(and(eq(files.institutionId, institutionId), eq(files.id, id)));
  }

  async delete(institutionId: string, id: string) {
    await this.db.delete(files).where(and(eq(files.institutionId, institutionId), eq(files.id, id)));
  }
}
