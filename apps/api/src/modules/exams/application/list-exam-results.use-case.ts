import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { bestAttempt } from "../domain/attempt";
import type { ExamsDeps } from "./exams.deps";

/** Resultados del examen por alumno destinatario (docente de la clase). */
export class ListExamResultsUseCase {
  constructor(private readonly d: ExamsDeps) {}

  async execute(actor: Actor, assignmentId: string) {
    const { assignment } = await this.d.assignments.forTeacher(actor, assignmentId);
    const [studentIds, attempts, subs, scale] = await Promise.all([
      this.d.assignments.recipientIds(actor.institutionId, assignmentId),
      this.d.attempts.list(actor.institutionId, { assignmentIds: [assignmentId] }),
      this.d.submissions.list(actor.institutionId, { assignmentIds: [assignmentId] }),
      this.d.grades.scale(actor),
    ]);
    const names = await this.d.people.names(actor.institutionId, studentIds);
    const max = assignment.maxPointsMilli;
    const rows = [];
    for (const id of studentIds) {
      const mine = attempts.filter((a) => a.studentId === id);
      const done = mine.filter((a) => a.submittedAt);
      const best = bestAttempt(mine);
      const grade = await this.d.grades.teacherGrade(actor.institutionId, assignmentId, id);
      const exempt = subs.find((s) => s.studentId === id)?.status === "exempt";
      const status = exempt
        ? "exempt"
        : mine.some((a) => !a.submittedAt)
          ? "in_progress"
          : done.length === 0
            ? "not_started"
            : best?.pending
              ? "pending"
              : grade?.published
                ? "graded"
                : "draft";
      const last = done.map((a) => a.submittedAt as Date).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
      rows.push({
        student: { id, fullName: names.get(id)?.fullName ?? "", username: names.get(id)?.username ?? "" },
        status: status as "exempt" | "in_progress" | "not_started" | "pending" | "graded" | "draft",
        attempts: done.length,
        bestAttemptId: best?.id ?? null,
        value: best && best.totalMilli !== null && max > 0 ? (best.totalMilli / max) * scale : null,
        lastSubmittedAt: last?.toISOString() ?? null,
      });
    }
    rows.sort((a, b) => a.student.fullName.localeCompare(b.student.fullName, "es"));
    return { maxPoints: fromMilli(max), rows };
  }
}
