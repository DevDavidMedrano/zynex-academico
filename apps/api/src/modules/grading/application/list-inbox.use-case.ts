import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { inboxBucket, normalizedGrade } from "../domain/grade";
import type { GradingDeps } from "./grading.deps";

export interface InboxFilter {
  courseId?: string;
  assignmentId?: string;
  termId?: string;
  status: "to_grade" | "draft" | "revision" | "graded" | "all";
  q?: string;
  order: "oldest" | "newest";
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

/** Bandeja «Evaluaciones»: entregas enviadas de las clases del docente, filtradas (beta app.js:1035-1063). */
export class ListInboxUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, f: InboxFilter) {
    assertRole(actor, "teacher");
    const courses = (await this.d.courses.courses(actor.institutionId, { teacherId: actor.userId })).filter(
      (c) => !f.courseId || c.id === f.courseId,
    );
    const courseById = new Map(courses.map((c) => [c.id, c]));
    const assignments = (await this.d.assignments.listForCourses(actor.institutionId, [...courseById.keys()])).filter(
      (a) => (!f.assignmentId || a.id === f.assignmentId) && (!f.termId || a.termId === f.termId),
    );
    const byId = new Map(assignments.map((a) => [a.id, a]));
    const ids = [...byId.keys()];
    const [subs, grades] = await Promise.all([
      this.d.submissions.list(actor.institutionId, { assignmentIds: ids }),
      this.d.grades.list(actor.institutionId, { assignmentIds: ids }),
    ]);
    const gradeOf = new Map(grades.map((g) => [`${g.assignmentId}|${g.studentId}`, g]));
    const sent = subs.filter((s) => s.versions.length > 0 && s.status !== "exempt");
    const names = await this.d.people.names(actor.institutionId, [...new Set(sent.map((s) => s.studentId))]);
    const { gradeScale } = await this.d.settings.get(actor);

    const rows = sent
      .map((s) => {
        const a = byId.get(s.assignmentId);
        const course = a && courseById.get(a.courseId);
        if (!a || !course) return null;
        const last = s.versions.at(-1);
        if (!last) return null;
        const g = gradeOf.get(`${s.assignmentId}|${s.studentId}`) ?? null;
        const bucket = inboxBucket(s.status, g, last.number);
        return {
          bucket,
          row: {
            submissionId: s.id,
            assignment: { id: a.id, title: a.title, courseLabel: `${course.subject} · ${course.group}` },
            student: {
              id: s.studentId,
              fullName: names.get(s.studentId)?.fullName ?? "",
              username: names.get(s.studentId)?.username ?? "",
            },
            version: last.number,
            lastSubmittedAt: last.submittedAt.toISOString(),
            late: last.late,
            submissionStatus: s.status,
            isQuiz: a.evaluation === "quiz",
            grade: g
              ? {
                  id: g.id,
                  value: normalizedGrade(g, a.maxPointsMilli, gradeScale),
                  published: g.published,
                  needsReview: g.needsReview,
                }
              : null,
          },
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((x) => f.status === "all" || x.bucket === f.status)
      .filter(
        (x) =>
          !f.q || fold(x.row.student.fullName).includes(fold(f.q)) || fold(x.row.student.username).includes(fold(f.q)),
      )
      .map((x) => x.row)
      .sort((x, y) =>
        f.order === "oldest"
          ? x.lastSubmittedAt.localeCompare(y.lastSubmittedAt)
          : y.lastSubmittedAt.localeCompare(x.lastSubmittedAt),
      );
    return { rows };
  }
}
