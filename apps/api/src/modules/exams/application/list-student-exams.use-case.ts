import type { Actor } from "../../../shared/kernel/actor";
import type { ExamsDeps } from "./exams.deps";
import { decideStart } from "./start-rules";

/** Exámenes del alumno con su estado (en curso, disponible, próximamente, presentado, vencido, exento). */
export class ListStudentExamsUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor) {
    const items = (await this.d.assignments.listForStudent(actor)).filter((i) => i.assignment.evaluation === "quiz");
    const ids = items.map((i) => i.assignment.id);
    const [attempts, subs, quizzes, views] = await Promise.all([
      this.d.attempts.list(actor.institutionId, { assignmentIds: ids, studentId: actor.userId }),
      this.d.submissions.list(actor.institutionId, { assignmentIds: ids, studentId: actor.userId }),
      this.d.quizzes.findMany(actor.institutionId, ids),
      this.d.grades.views(
        actor,
        new Map(items.map((i) => [i.assignment.id, i.assignment.maxPointsMilli])),
        actor.userId,
      ),
    ]);
    const now = this.d.clock.now();
    return items
      .map(({ assignment: a, course }) => {
        const mine = attempts.filter((t) => t.assignmentId === a.id);
        const submission = subs.find((s) => s.assignmentId === a.id);
        const done = mine.filter((t) => t.submittedAt).length;
        const open = mine.some((t) => !t.submittedAt && (t.endsAt === null || t.endsAt.getTime() > now.getTime()));
        const decision = decideStart(a, submission, now);
        const grade = views.find((v) => v.published && v.assignmentId === a.id && submission?.status !== "exempt");
        const state =
          submission?.status === "exempt"
            ? "exempt"
            : open
              ? "in_progress"
              : now.getTime() < a.availableFrom.getTime()
                ? "upcoming"
                : done > 0
                  ? "submitted"
                  : decision.allowed
                    ? "available"
                    : "overdue";
        return {
          id: a.id,
          title: a.title,
          course: { id: course.id, subject: course.subject, group: course.group },
          availableFrom: a.availableFrom.toISOString(),
          dueAt: a.dueAt.toISOString(),
          state: state as "exempt" | "in_progress" | "upcoming" | "submitted" | "available" | "overdue",
          attemptsUsed: done,
          maxAttempts: a.maxAttempts,
          durationMinutes: quizzes.find((q) => q.assignmentId === a.id)?.settings.durationMinutes ?? 0,
          value: grade?.value ?? null,
        };
      })
      .sort((x, y) => x.dueAt.localeCompare(y.dueAt));
  }
}
