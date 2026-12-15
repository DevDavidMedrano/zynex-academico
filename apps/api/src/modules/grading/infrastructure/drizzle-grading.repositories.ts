import { and, asc, count, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { courseWeightings, grades, rubricTemplates } from "../../../infrastructure/db/schema";
import { milliToDecimalString, toMilli } from "../../../shared/kernel/decimal";
import type {
  GradeRepository,
  RubricTemplateRecord,
  RubricTemplateRepository,
  WeightingRepository,
} from "../application/ports/grade.repository.port";
import type { Weighting } from "../domain/final-grade";
import type { Grade, QualitativeLevel } from "../domain/grade";

type Row = typeof grades.$inferSelect;

const toGrade = (r: Row): Grade => ({
  id: r.id,
  institutionId: r.institutionId,
  assignmentId: r.assignmentId,
  studentId: r.studentId,
  pointsMilli: toMilli(r.points),
  rubricScores: r.rubricScores
    ? Object.fromEntries(Object.entries(r.rubricScores).map(([k, v]) => [k, v === null ? null : toMilli(v)]))
    : null,
  qualitativeLevel: r.qualitativeLevel as QualitativeLevel | null,
  feedback: r.feedback,
  privateNote: r.privateNote,
  published: r.published,
  gradedVersion: r.gradedVersion,
  late: r.late,
  penaltyPct: r.penaltyPct,
  needsReview: r.needsReview,
  pending: r.pending,
  gradedBy: r.gradedBy,
  gradedAt: r.gradedAt,
});

const toRow = (g: Grade) => ({
  id: g.id,
  institutionId: g.institutionId,
  assignmentId: g.assignmentId,
  studentId: g.studentId,
  points: milliToDecimalString(g.pointsMilli),
  rubricScores: g.rubricScores
    ? Object.fromEntries(
        Object.entries(g.rubricScores).map(([k, v]) => [k, v === null ? null : milliToDecimalString(v)]),
      )
    : null,
  qualitativeLevel: g.qualitativeLevel,
  feedback: g.feedback,
  privateNote: g.privateNote,
  published: g.published,
  publishedAt: g.published ? g.gradedAt : null,
  gradedVersion: g.gradedVersion,
  late: g.late,
  penaltyPct: g.penaltyPct,
  needsReview: g.needsReview,
  pending: g.pending,
  gradedBy: g.gradedBy,
  gradedAt: g.gradedAt,
});

export class DrizzleGradeRepository implements GradeRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async findOne(institutionId: string, assignmentId: string, studentId: string) {
    const [row] = await this.db
      .select()
      .from(grades)
      .where(
        and(
          eq(grades.institutionId, institutionId),
          eq(grades.assignmentId, assignmentId),
          eq(grades.studentId, studentId),
        ),
      );
    return row ? toGrade(row) : null;
  }

  async findByIds(institutionId: string, ids: readonly string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(grades)
      .where(and(eq(grades.institutionId, institutionId), inArray(grades.id, [...ids])));
    return rows.map(toGrade);
  }

  async list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }) {
    if (filter.assignmentIds.length === 0) return [];
    const conditions: SQL[] = [
      eq(grades.institutionId, institutionId),
      inArray(grades.assignmentId, [...filter.assignmentIds]),
    ];
    if (filter.studentId) conditions.push(eq(grades.studentId, filter.studentId));
    return (
      await this.db
        .select()
        .from(grades)
        .where(and(...conditions))
    ).map(toGrade);
  }

  async save(g: Grade): Promise<string> {
    const row = toRow(g);
    const { id: _id, institutionId: _i, assignmentId: _a, studentId: _s, ...changes } = row;
    const [saved] = await this.db
      .insert(grades)
      .values(row)
      .onConflictDoUpdate({
        target: [grades.assignmentId, grades.studentId],
        set: {
          ...changes,
          // Conserva la fecha de la primera publicación mientras siga publicada.
          publishedAt: sql`case when excluded.published and ${grades.published} then ${grades.publishedAt} when excluded.published then excluded.published_at else null end`,
        },
      })
      .returning({ id: grades.id });
    return saved?.id ?? g.id;
  }

  async setPublished(institutionId: string, ids: readonly string[], publishedAt: Date) {
    if (ids.length === 0) return;
    await this.db
      .update(grades)
      .set({ published: true, publishedAt })
      .where(and(eq(grades.institutionId, institutionId), inArray(grades.id, [...ids])));
  }

  async hasAny(institutionId: string, assignmentId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(grades)
      .where(and(eq(grades.institutionId, institutionId), eq(grades.assignmentId, assignmentId)));
    return (row?.n ?? 0) > 0;
  }
}

export class DrizzleWeightingRepository implements WeightingRepository {
  constructor(private readonly ctx: DbContext) {}

  async get(institutionId: string, courseId: string): Promise<Weighting | null> {
    const [row] = await this.ctx
      .executor()
      .select()
      .from(courseWeightings)
      .where(and(eq(courseWeightings.institutionId, institutionId), eq(courseWeightings.courseId, courseId)));
    return row
      ? { homework: row.homework, exams: row.exams, projects: row.projects, participation: row.participation }
      : null;
  }

  async save(institutionId: string, courseId: string, w: Weighting, updatedBy: string) {
    await this.ctx
      .executor()
      .insert(courseWeightings)
      .values({ courseId, institutionId, ...w, updatedBy })
      .onConflictDoUpdate({ target: courseWeightings.courseId, set: { ...w, updatedBy, updatedAt: new Date() } });
  }
}

export class DrizzleRubricTemplateRepository implements RubricTemplateRepository {
  constructor(private readonly ctx: DbContext) {}

  async list(institutionId: string): Promise<RubricTemplateRecord[]> {
    const rows = await this.ctx
      .executor()
      .select()
      .from(rubricTemplates)
      .where(eq(rubricTemplates.institutionId, institutionId))
      .orderBy(asc(rubricTemplates.name));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      criteria: r.criteria.map((c) => ({ name: c.name, description: c.description, maxMilli: toMilli(c.max) })),
    }));
  }

  async insert(institutionId: string, t: RubricTemplateRecord, createdBy: string) {
    await this.ctx
      .executor()
      .insert(rubricTemplates)
      .values({
        id: t.id,
        institutionId,
        name: t.name,
        criteria: t.criteria.map((c) => ({
          name: c.name,
          description: c.description,
          max: milliToDecimalString(c.maxMilli),
        })),
        createdBy,
      });
  }
}
