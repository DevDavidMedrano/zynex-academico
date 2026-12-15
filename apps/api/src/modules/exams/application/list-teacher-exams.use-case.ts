import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import type { ExamsDeps } from "./exams.deps";
import { isRecipientOf } from "./recipients";

/** Exámenes de las clases del docente con sus conteos (presentando, enviados, por revisar). */
export class ListTeacherExamsUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor, courseId?: string) {
    assertRole(actor, "teacher");
    const courses = (await this.d.courses.courses(actor.institutionId, { teacherId: actor.userId })).filter(
      (c) => !courseId || c.id === courseId,
    );
    const byId = new Map(courses.map((c) => [c.id, c]));
    const exams = (await this.d.assignments.listForCourses(actor.institutionId, [...byId.keys()])).filter(
      (a) => a.evaluation === "quiz",
    );
    const ids = exams.map((a) => a.id);
    const [quizzes, attempts] = await Promise.all([
      this.d.quizzes.findMany(actor.institutionId, ids),
      this.d.attempts.list(actor.institutionId, { assignmentIds: ids }),
    ]);
    const now = this.d.clock.now();
    const rows = [];
    for (const a of exams) {
      const course = byId.get(a.courseId);
      if (!course) continue;
      const mine = attempts.filter((t) => t.assignmentId === a.id);
      const recipients = (await this.d.assignments.recipientIds(actor.institutionId, a.id)).filter((s) =>
        isRecipientOf(a, s),
      );
      const submittedStudents = new Set(mine.filter((t) => t.submittedAt).map((t) => t.studentId));
      rows.push({
        id: a.id,
        title: a.title,
        course: { id: course.id, subject: course.subject, group: course.group },
        publication: a.publication,
        visible: this.d.assignments.isVisible(a, now),
        availableFrom: a.availableFrom.toISOString(),
        dueAt: a.dueAt.toISOString(),
        questions: quizzes.find((q) => q.assignmentId === a.id)?.questions.length ?? 0,
        maxPoints: fromMilli(a.maxPointsMilli),
        counts: {
          recipients: recipients.length,
          inProgress: new Set(mine.filter((t) => !t.submittedAt).map((t) => t.studentId)).size,
          submitted: submittedStudents.size,
          pending: new Set(mine.filter((t) => t.submittedAt && t.pending).map((t) => t.studentId)).size,
        },
      });
    }
    return rows.sort((x, y) => y.dueAt.localeCompare(x.dueAt));
  }
}
