import { and, asc, count, eq } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { courses, groups, subjects } from "../../../infrastructure/db/schema";
import type { CatalogRepository } from "../application/ports/academic.repository.port";
import type { CatalogItem, CatalogKind } from "../domain/course";

const TABLES = { group: groups, subject: subjects } as const;
const FK = { group: courses.groupId, subject: courses.subjectId } as const;

/** Grupos y materias tienen la misma forma (id, institución, nombre); un solo repositorio los atiende. */
export class DrizzleCatalogRepository implements CatalogRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async list(kind: CatalogKind, institutionId: string) {
    const t = TABLES[kind];
    return this.db
      .select({ id: t.id, institutionId: t.institutionId, name: t.name, coursesCount: count(courses.id) })
      .from(t)
      .leftJoin(courses, eq(FK[kind], t.id))
      .where(eq(t.institutionId, institutionId))
      .groupBy(t.id)
      .orderBy(asc(t.name));
  }

  async findById(kind: CatalogKind, institutionId: string, id: string) {
    const t = TABLES[kind];
    const [row] = await this.db
      .select({ id: t.id, institutionId: t.institutionId, name: t.name })
      .from(t)
      .where(and(eq(t.institutionId, institutionId), eq(t.id, id)));
    return row ?? null;
  }

  async insert(kind: CatalogKind, item: CatalogItem) {
    await this.db.insert(TABLES[kind]).values(item);
  }

  async rename(kind: CatalogKind, item: CatalogItem) {
    const t = TABLES[kind];
    await this.db
      .update(t)
      .set({ name: item.name })
      .where(and(eq(t.institutionId, item.institutionId), eq(t.id, item.id)));
  }

  async delete(kind: CatalogKind, institutionId: string, id: string) {
    const t = TABLES[kind];
    await this.db.delete(t).where(and(eq(t.institutionId, institutionId), eq(t.id, id)));
  }
}
