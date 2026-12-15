import { and, asc, count, eq, inArray, isNull, lte, type SQL, sql } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { quizAttempts, quizzes, type StoredQuestion } from "../../../infrastructure/db/schema";
import { milliToDecimalString, toMilli } from "../../../shared/kernel/decimal";
import type { AttemptRepository, Quiz, QuizRepository } from "../application/ports/exam.repository.port";
import { ANSWER_GRACE_MS, type Attempt } from "../domain/attempt";
import type { Question, QuizSettings } from "../domain/quiz";

const toQuestion = (q: StoredQuestion): Question => ({
  id: q.id,
  type: q.type,
  text: q.text,
  pointsMilli: toMilli(q.points),
  options: q.options.map((o) => ({ id: o.id, text: o.text, correct: o.correct })),
  keywords: [...q.keywords],
  guide: q.guide,
});
const toStored = (q: Question): StoredQuestion => {
  const { pointsMilli, ...rest } = q;
  return { ...rest, points: milliToDecimalString(pointsMilli) };
};

type QuizRow = typeof quizzes.$inferSelect;
const toQuiz = (r: QuizRow): Quiz => ({
  assignmentId: r.assignmentId,
  institutionId: r.institutionId,
  settings: {
    durationMinutes: r.durationMinutes,
    shuffle: r.shuffle,
    grading: r.grading as QuizSettings["grading"],
    showAnswers: r.showAnswers as QuizSettings["showAnswers"],
    publish: r.publish as QuizSettings["publish"],
  },
  questions: r.questions.map(toQuestion),
});

export class DrizzleQuizRepository implements QuizRepository {
  constructor(private readonly ctx: DbContext) {}

  async find(institutionId: string, assignmentId: string) {
    const [row] = await this.ctx
      .executor()
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.institutionId, institutionId), eq(quizzes.assignmentId, assignmentId)));
    return row ? toQuiz(row) : null;
  }

  async findMany(institutionId: string, assignmentIds: readonly string[]) {
    if (assignmentIds.length === 0) return [];
    const rows = await this.ctx
      .executor()
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.institutionId, institutionId), inArray(quizzes.assignmentId, [...assignmentIds])));
    return rows.map(toQuiz);
  }

  async save(q: Quiz) {
    const values = {
      assignmentId: q.assignmentId,
      institutionId: q.institutionId,
      ...q.settings,
      questions: q.questions.map(toStored),
    };
    const { assignmentId: _a, institutionId: _i, ...changes } = values;
    await this.ctx
      .executor()
      .insert(quizzes)
      .values(values)
      .onConflictDoUpdate({ target: quizzes.assignmentId, set: { ...changes, updatedAt: new Date() } });
  }
}

type AttemptRow = typeof quizAttempts.$inferSelect;
const toAttempt = (r: AttemptRow): Attempt => ({
  id: r.id,
  institutionId: r.institutionId,
  assignmentId: r.assignmentId,
  studentId: r.studentId,
  number: r.number,
  startedAt: r.startedAt,
  endsAt: r.endsAt,
  submittedAt: r.submittedAt,
  autoSubmitted: r.autoSubmitted,
  late: r.late,
  answers: r.answers,
  questionOrder: r.questionOrder,
  optionOrder: r.optionOrder,
  scores: r.scores
    ? Object.fromEntries(Object.entries(r.scores).map(([k, v]) => [k, v === null ? null : toMilli(v)]))
    : null,
  totalMilli: r.total === null ? null : toMilli(r.total),
  pending: r.pending,
  versionNumber: r.versionNumber,
});

export class DrizzleAttemptRepository implements AttemptRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  private byId(institutionId: string, id: string) {
    return and(eq(quizAttempts.institutionId, institutionId), eq(quizAttempts.id, id));
  }

  async findById(institutionId: string, id: string) {
    const [row] = await this.db.select().from(quizAttempts).where(this.byId(institutionId, id));
    return row ? toAttempt(row) : null;
  }

  async lockById(institutionId: string, id: string) {
    const [row] = await this.db.select().from(quizAttempts).where(this.byId(institutionId, id)).for("update");
    return row ? toAttempt(row) : null;
  }

  async list(institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }) {
    if (filter.assignmentIds.length === 0) return [];
    const conditions: SQL[] = [
      eq(quizAttempts.institutionId, institutionId),
      inArray(quizAttempts.assignmentId, [...filter.assignmentIds]),
    ];
    if (filter.studentId) conditions.push(eq(quizAttempts.studentId, filter.studentId));
    return (
      await this.db
        .select()
        .from(quizAttempts)
        .where(and(...conditions))
    ).map(toAttempt);
  }

  async lockForStudent(assignmentId: string, studentId: string) {
    // Bloqueo consultivo por examen y alumno (se libera al terminar la transacción).
    await this.db.execute(sql`select pg_advisory_xact_lock(hashtext(${`${assignmentId}|${studentId}`}))`);
  }

  async countForAssignment(institutionId: string, assignmentId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(quizAttempts)
      .where(and(eq(quizAttempts.institutionId, institutionId), eq(quizAttempts.assignmentId, assignmentId)));
    return row?.n ?? 0;
  }

  async insert(a: Attempt) {
    await this.db.insert(quizAttempts).values({
      id: a.id,
      institutionId: a.institutionId,
      assignmentId: a.assignmentId,
      studentId: a.studentId,
      number: a.number,
      startedAt: a.startedAt,
      endsAt: a.endsAt,
      late: a.late,
      answers: a.answers,
      questionOrder: a.questionOrder,
      optionOrder: a.optionOrder,
    });
  }

  async saveAnswers(institutionId: string, id: string, answers: Attempt["answers"]) {
    await this.db.update(quizAttempts).set({ answers }).where(this.byId(institutionId, id));
  }

  async saveResult(institutionId: string, a: Attempt) {
    await this.db
      .update(quizAttempts)
      .set({
        submittedAt: a.submittedAt,
        autoSubmitted: a.autoSubmitted,
        scores: a.scores
          ? Object.fromEntries(
              Object.entries(a.scores).map(([k, v]) => [k, v === null ? null : milliToDecimalString(v)]),
            )
          : null,
        total: a.totalMilli === null ? null : milliToDecimalString(a.totalMilli),
        pending: a.pending,
        versionNumber: a.versionNumber,
      })
      .where(this.byId(institutionId, a.id));
  }

  async findExpiredOpen(now: Date, limit: number) {
    return this.db
      .select({ id: quizAttempts.id, institutionId: quizAttempts.institutionId })
      .from(quizAttempts)
      .where(and(isNull(quizAttempts.submittedAt), lte(quizAttempts.endsAt, new Date(now.getTime() - ANSWER_GRACE_MS))))
      .orderBy(asc(quizAttempts.endsAt))
      .limit(limit);
  }
}
