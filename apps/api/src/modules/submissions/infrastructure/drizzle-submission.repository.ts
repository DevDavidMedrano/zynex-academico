import { and, asc, count, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import {
  receiptCounters,
  submissions,
  submissionVersionFiles,
  submissionVersions,
} from "../../../infrastructure/db/schema";
import type { SubmissionRepository } from "../application/ports/submission.repository.port";
import type { Submission, SubmissionContent, SubmissionStatus, SubmissionVersion } from "../domain/submission";

type Row = typeof submissions.$inferSelect;
type VersionRow = typeof submissionVersions.$inferSelect;

const toVersion = (v: VersionRow, fileIds: string[]): SubmissionVersion => ({
  number: v.number,
  receiptNumber: v.receiptNumber,
  late: v.late,
  submittedAt: v.submittedAt,
  submittedBy: v.submittedBy,
  text: v.text,
  links: v.links,
  comment: v.comment,
  fileIds,
});

export class DrizzleSubmissionRepository implements SubmissionRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  /** Carga las versiones (y sus archivos) de varias entregas en dos consultas. */
  private async hydrate(rows: Row[]): Promise<Submission[]> {
    if (rows.length === 0) return [];
    const versions = await this.db
      .select()
      .from(submissionVersions)
      .where(
        inArray(
          submissionVersions.submissionId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(submissionVersions.number));
    const files = versions.length
      ? await this.db
          .select()
          .from(submissionVersionFiles)
          .where(
            inArray(
              submissionVersionFiles.versionId,
              versions.map((v) => v.id),
            ),
          )
          .orderBy(asc(submissionVersionFiles.position))
      : [];
    const filesByVersion = new Map<string, string[]>();
    for (const f of files) filesByVersion.set(f.versionId, [...(filesByVersion.get(f.versionId) ?? []), f.fileId]);
    return rows.map((r) => ({
      id: r.id,
      institutionId: r.institutionId,
      assignmentId: r.assignmentId,
      studentId: r.studentId,
      status: r.status as SubmissionStatus,
      draft: r.draft,
      versions: versions
        .filter((v) => v.submissionId === r.id)
        .map((v) => toVersion(v, filesByVersion.get(v.id) ?? [])),
      revision:
        r.revisionDueAt && r.revisionRequestedAt
          ? {
              instructions: r.revisionInstructions ?? "",
              dueAt: r.revisionDueAt,
              requestedAt: r.revisionRequestedAt,
              requestedBy: r.revisionRequestedBy ?? "",
            }
          : null,
    }));
  }

  async findById(institutionId: string, id: string) {
    const rows = await this.db
      .select()
      .from(submissions)
      .where(and(eq(submissions.institutionId, institutionId), eq(submissions.id, id)));
    return (await this.hydrate(rows))[0] ?? null;
  }

  async lockOrCreate(institutionId: string, assignmentId: string, studentId: string, newId: string) {
    await this.db
      .insert(submissions)
      .values({ id: newId, institutionId, assignmentId, studentId, status: "draft", draft: null })
      .onConflictDoNothing({ target: [submissions.assignmentId, submissions.studentId] });
    const rows = await this.db
      .select()
      .from(submissions)
      .where(
        and(
          eq(submissions.institutionId, institutionId),
          eq(submissions.assignmentId, assignmentId),
          eq(submissions.studentId, studentId),
        ),
      )
      .for("update");
    const [locked] = await this.hydrate(rows);
    if (!locked) throw new Error("No se pudo obtener la entrega.");
    return locked;
  }

  async studentsWithVersions(institutionId: string, assignmentId: string) {
    const rows = await this.db
      .selectDistinct({ studentId: submissions.studentId })
      .from(submissions)
      .innerJoin(submissionVersions, eq(submissionVersions.submissionId, submissions.id))
      .where(and(eq(submissions.institutionId, institutionId), eq(submissions.assignmentId, assignmentId)));
    return rows.map((r) => r.studentId);
  }

  async findOne(institutionId: string, assignmentId: string, studentId: string) {
    const rows = await this.db
      .select()
      .from(submissions)
      .where(
        and(
          eq(submissions.institutionId, institutionId),
          eq(submissions.assignmentId, assignmentId),
          eq(submissions.studentId, studentId),
        ),
      );
    return (await this.hydrate(rows))[0] ?? null;
  }

  async list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }) {
    if (filter.assignmentIds.length === 0) return [];
    const conditions: SQL[] = [
      eq(submissions.institutionId, institutionId),
      inArray(submissions.assignmentId, [...filter.assignmentIds]),
    ];
    if (filter.studentId) conditions.push(eq(submissions.studentId, filter.studentId));
    return this.hydrate(
      await this.db
        .select()
        .from(submissions)
        .where(and(...conditions)),
    );
  }

  async insert(s: Submission) {
    await this.db.insert(submissions).values({
      id: s.id,
      institutionId: s.institutionId,
      assignmentId: s.assignmentId,
      studentId: s.studentId,
      status: s.status,
      draft: s.draft,
    });
  }

  private where(institutionId: string, id: string) {
    return and(eq(submissions.institutionId, institutionId), eq(submissions.id, id));
  }

  async saveDraft(institutionId: string, id: string, draft: SubmissionContent | null) {
    await this.db.update(submissions).set({ draft, updatedAt: new Date() }).where(this.where(institutionId, id));
  }

  async setStatus(institutionId: string, id: string, status: SubmissionStatus) {
    await this.db.update(submissions).set({ status, updatedAt: new Date() }).where(this.where(institutionId, id));
  }

  async setRevision(institutionId: string, id: string, revision: Submission["revision"]) {
    await this.db
      .update(submissions)
      .set({
        revisionInstructions: revision?.instructions ?? null,
        revisionDueAt: revision?.dueAt ?? null,
        revisionRequestedAt: revision?.requestedAt ?? null,
        revisionRequestedBy: revision?.requestedBy ?? null,
        updatedAt: new Date(),
      })
      .where(this.where(institutionId, id));
  }

  async addVersion(
    institutionId: string,
    submissionId: string,
    id: string,
    v: SubmissionVersion,
    idempotencyKey: string | null,
  ) {
    await this.db.insert(submissionVersions).values({
      id,
      institutionId,
      submissionId,
      number: v.number,
      receiptNumber: v.receiptNumber,
      late: v.late,
      text: v.text,
      links: v.links,
      comment: v.comment,
      submittedAt: v.submittedAt,
      submittedBy: v.submittedBy,
      idempotencyKey,
    });
    if (v.fileIds.length > 0) {
      await this.db
        .insert(submissionVersionFiles)
        .values(v.fileIds.map((fileId, position) => ({ versionId: id, fileId, position })));
    }
  }

  async findVersionByIdempotencyKey(submissionId: string, key: string) {
    const [row] = await this.db
      .select()
      .from(submissionVersions)
      .where(and(eq(submissionVersions.submissionId, submissionId), eq(submissionVersions.idempotencyKey, key)));
    if (!row) return null;
    const files = await this.db
      .select()
      .from(submissionVersionFiles)
      .where(eq(submissionVersionFiles.versionId, row.id))
      .orderBy(asc(submissionVersionFiles.position));
    return toVersion(
      row,
      files.map((f) => f.fileId),
    );
  }

  async nextReceiptSequence(institutionId: string, year: number) {
    const [row] = await this.db
      .insert(receiptCounters)
      .values({ institutionId, year, last: 1 })
      .onConflictDoUpdate({
        target: [receiptCounters.institutionId, receiptCounters.year],
        set: { last: sql`${receiptCounters.last} + 1` },
      })
      .returning({ last: receiptCounters.last });
    if (!row) throw new Error("No se pudo generar el folio.");
    return row.last;
  }

  async stats(institutionId: string, assignmentIds: readonly string[]) {
    const map = new Map<string, { submitted: number; exempt: number }>();
    if (assignmentIds.length === 0) return map;
    const hasVersion = sql<boolean>`exists (select 1 from ${submissionVersions} where ${submissionVersions.submissionId} = ${submissions.id})`;
    const rows = await this.db
      .select({
        assignmentId: submissions.assignmentId,
        submitted: sql<number>`count(*) filter (where ${hasVersion} and ${submissions.status} <> 'exempt')::int`,
        exempt: sql<number>`count(*) filter (where ${submissions.status} = 'exempt')::int`,
      })
      .from(submissions)
      .where(and(eq(submissions.institutionId, institutionId), inArray(submissions.assignmentId, [...assignmentIds])))
      .groupBy(submissions.assignmentId);
    for (const r of rows) map.set(r.assignmentId, { submitted: Number(r.submitted), exempt: Number(r.exempt) });
    return map;
  }

  async hasAny(institutionId: string, assignmentId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(submissions)
      .where(and(eq(submissions.institutionId, institutionId), eq(submissions.assignmentId, assignmentId)));
    return (row?.n ?? 0) > 0;
  }
}
