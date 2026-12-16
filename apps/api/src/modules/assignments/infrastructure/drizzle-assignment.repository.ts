import { and, asc, eq, gt, inArray, isNull, lte, or, type SQL } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { assignmentFiles, assignmentRecipients, assignments } from "../../../infrastructure/db/schema";
import { milliToDecimalString, toMilli } from "../../../shared/kernel/decimal";
import type { AssignmentFilter, AssignmentRepository } from "../application/ports/assignment.repository.port";
import type {
  Assignment,
  AssignmentKind,
  Evaluation,
  LatePolicy,
  Publication,
  SubmissionMode,
} from "../domain/assignment";

type Row = typeof assignments.$inferSelect;

const toAssignment = (r: Row, studentIds: string[]): Assignment => ({
  id: r.id,
  institutionId: r.institutionId,
  courseId: r.courseId,
  termId: r.termId,
  kind: r.kind as AssignmentKind,
  title: r.title,
  instructions: r.instructions,
  publication: r.publication as Publication,
  publishAt: r.publishAt,
  availableFrom: r.availableFrom,
  dueAt: r.dueAt,
  closesAt: r.closesAt,
  submissionModes: r.submissionModes as SubmissionMode[],
  maxAttempts: r.maxAttempts,
  latePolicy: r.latePolicy as LatePolicy,
  latePenaltyPct: r.latePenaltyPct,
  recipients: r.recipientsMode === "students" ? { mode: "students", studentIds } : { mode: "group" },
  evaluation: r.evaluation as Evaluation,
  maxPointsMilli: toMilli(r.maxPoints),
  rubric:
    r.rubric?.map((c) => ({ id: c.id, name: c.name, description: c.description, maxMilli: toMilli(c.max) })) ?? null,
  links: r.links,
  createdBy: r.createdBy,
  createdAt: r.createdAt,
});

const toRow = (a: Assignment) => ({
  id: a.id,
  institutionId: a.institutionId,
  courseId: a.courseId,
  termId: a.termId,
  kind: a.kind,
  title: a.title,
  instructions: a.instructions,
  publication: a.publication,
  publishAt: a.publishAt,
  availableFrom: a.availableFrom,
  dueAt: a.dueAt,
  closesAt: a.closesAt,
  submissionModes: a.submissionModes,
  maxAttempts: a.maxAttempts,
  latePolicy: a.latePolicy,
  latePenaltyPct: a.latePenaltyPct,
  recipientsMode: a.recipients.mode,
  evaluation: a.evaluation,
  maxPoints: milliToDecimalString(a.maxPointsMilli),
  rubric:
    a.rubric?.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      max: milliToDecimalString(c.maxMilli),
    })) ?? null,
  links: a.links,
  createdBy: a.createdBy,
  createdAt: a.createdAt,
});

export class DrizzleAssignmentRepository implements AssignmentRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  private async recipientsOf(ids: readonly string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (ids.length === 0) return map;
    const rows = await this.db
      .select()
      .from(assignmentRecipients)
      .where(inArray(assignmentRecipients.assignmentId, [...ids]));
    for (const r of rows) map.set(r.assignmentId, [...(map.get(r.assignmentId) ?? []), r.studentId]);
    return map;
  }

  private async replaceChildren(a: Assignment, fileIds: readonly string[]) {
    await this.db.delete(assignmentRecipients).where(eq(assignmentRecipients.assignmentId, a.id));
    if (a.recipients.mode === "students" && a.recipients.studentIds.length > 0) {
      await this.db.insert(assignmentRecipients).values(
        a.recipients.studentIds.map((studentId) => ({
          assignmentId: a.id,
          studentId,
          institutionId: a.institutionId,
        })),
      );
    }
    await this.db.delete(assignmentFiles).where(eq(assignmentFiles.assignmentId, a.id));
    if (fileIds.length > 0) {
      await this.db
        .insert(assignmentFiles)
        .values(
          [...new Set(fileIds)].map((fileId) => ({ assignmentId: a.id, fileId, institutionId: a.institutionId })),
        );
    }
  }

  async insert(a: Assignment, fileIds: readonly string[]) {
    await this.db.insert(assignments).values(toRow(a));
    await this.replaceChildren(a, fileIds);
  }

  async update(a: Assignment, fileIds: readonly string[]) {
    await this.db
      .update(assignments)
      .set({ ...toRow(a), updatedAt: new Date() })
      .where(and(eq(assignments.institutionId, a.institutionId), eq(assignments.id, a.id)));
    await this.replaceChildren(a, fileIds);
  }

  async findById(institutionId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.institutionId, institutionId), eq(assignments.id, id)));
    if (!row) return null;
    return toAssignment(row, (await this.recipientsOf([id])).get(id) ?? []);
  }

  async list(institutionId: string, filter: AssignmentFilter) {
    if (filter.courseIds.length === 0) return [];
    const conditions: SQL[] = [
      eq(assignments.institutionId, institutionId),
      inArray(assignments.courseId, [...filter.courseIds]),
    ];
    if (filter.publication) conditions.push(eq(assignments.publication, filter.publication));
    const rows = await this.db
      .select()
      .from(assignments)
      .where(and(...conditions));
    const recipients = await this.recipientsOf(rows.map((r) => r.id));
    return rows.map((r) => toAssignment(r, recipients.get(r.id) ?? []));
  }

  async delete(institutionId: string, id: string) {
    await this.db.delete(assignments).where(and(eq(assignments.institutionId, institutionId), eq(assignments.id, id)));
  }

  /** Visible = publicada, o programada cuya hora ya llegó (misma regla que el dominio `isVisible`). */
  private visibleAt(now: Date) {
    return or(
      eq(assignments.publication, "published"),
      and(eq(assignments.publication, "scheduled"), lte(assignments.publishAt, now)),
    );
  }

  async findToAnnounce(now: Date, limit: number) {
    return this.db
      .select({ id: assignments.id, institutionId: assignments.institutionId })
      .from(assignments)
      .where(and(isNull(assignments.announcedAt), this.visibleAt(now)))
      .orderBy(asc(assignments.publishAt), asc(assignments.createdAt))
      .limit(limit);
  }

  async markAnnounced(institutionId: string, id: string, at: Date) {
    await this.db
      .update(assignments)
      .set({ announcedAt: at })
      .where(and(eq(assignments.institutionId, institutionId), eq(assignments.id, id)));
  }

  async findDueSoon(now: Date, until: Date, limit: number) {
    return this.db
      .select({ id: assignments.id, institutionId: assignments.institutionId })
      .from(assignments)
      .where(
        and(
          isNull(assignments.remindedAt),
          gt(assignments.dueAt, now),
          lte(assignments.dueAt, until),
          this.visibleAt(now),
        ),
      )
      .orderBy(asc(assignments.dueAt))
      .limit(limit);
  }

  async markReminded(institutionId: string, id: string, at: Date) {
    await this.db
      .update(assignments)
      .set({ remindedAt: at })
      .where(and(eq(assignments.institutionId, institutionId), eq(assignments.id, id)));
  }

  async fileIds(institutionId: string, assignmentIds: readonly string[]) {
    const map = new Map<string, string[]>();
    if (assignmentIds.length === 0) return map;
    const rows = await this.db
      .select()
      .from(assignmentFiles)
      .where(
        and(
          eq(assignmentFiles.institutionId, institutionId),
          inArray(assignmentFiles.assignmentId, [...assignmentIds]),
        ),
      );
    for (const r of rows) map.set(r.assignmentId, [...(map.get(r.assignmentId) ?? []), r.fileId]);
    return map;
  }
}
