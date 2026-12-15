import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { categoryOf } from "../../assignments";
import { studentStatus } from "../../submissions";
import { DEFAULT_WEIGHTING, finalGrade } from "../domain/final-grade";
import { isStaleGrade, normalizedGrade } from "../domain/grade";
import type { GradingDeps } from "./grading.deps";

/**
 * Calificaciones del alumno: solo notas **publicadas** (nunca borradores ni observaciones privadas). En corrección se
 * conserva y cuenta la nota anterior (decisión del usuario). Promedio general = promedio de los finales por materia.
 */
export class GetMyGradesUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, termId?: string) {
    const items = (await this.d.assignments.listForStudent(actor)).filter(
      (i) => !termId || i.assignment.termId === termId,
    );
    const ids = items.map((i) => i.assignment.id);
    const [subs, grades, settings] = await Promise.all([
      this.d.submissions.list(actor.institutionId, { assignmentIds: ids, studentId: actor.userId }),
      this.d.grades.list(actor.institutionId, { assignmentIds: ids, studentId: actor.userId }),
      this.d.settings.get(actor),
    ]);
    const now = this.d.clock.now();
    const byCourse = new Map<string, typeof items>();
    for (const i of items) byCourse.set(i.course.id, [...(byCourse.get(i.course.id) ?? []), i]);

    const courses = [];
    for (const [courseId, list] of byCourse) {
      const weights = (await this.d.weightings.get(actor.institutionId, courseId)) ?? DEFAULT_WEIGHTING;
      const rows = list
        .sort((x, y) => x.assignment.dueAt.getTime() - y.assignment.dueAt.getTime())
        .map(({ assignment: a }) => {
          const s = subs.find((x) => x.assignmentId === a.id) ?? null;
          // Un exento nunca muestra ni cuenta nota (AGENTS §16), aunque la tuviera antes de exentarlo.
          const g =
            s?.status === "exempt" ? null : (grades.find((x) => x.assignmentId === a.id && x.published) ?? null);
          const stale = g ? isStaleGrade(g.gradedVersion, s?.versions.length || null) : false;
          const value = g ? normalizedGrade(g, a.maxPointsMilli, settings.gradeScale) : null;
          return {
            assignmentId: a.id,
            title: a.title,
            category: categoryOf(a.kind),
            dueAt: a.dueAt.toISOString(),
            status: studentStatus(a, s, now, { hasGrade: !!g && !stale, published: !!g && !stale }),
            value,
            qualitativeLevel: g?.qualitativeLevel ?? null,
            penaltyPct: g?.penaltyPct ?? 0,
            inRevision: s?.status === "revision_requested" || stale,
            feedback: g?.feedback ?? "",
            rubric:
              g && a.rubric
                ? a.rubric.map((c) => ({
                    name: c.name,
                    description: c.description,
                    max: fromMilli(c.maxMilli),
                    points: g.rubricScores?.[c.id] == null ? null : fromMilli(g.rubricScores[c.id] as number),
                  }))
                : null,
          };
        });
      const result = finalGrade(
        rows.map((r) => ({ category: r.category, value: r.value })),
        weights,
      );
      const course = list[0]?.course;
      if (!course) continue;
      courses.push({
        course: { id: course.id, subject: course.subject, group: course.group },
        final: result.final,
        categories: result.categories,
        items: rows,
      });
    }
    courses.sort((x, y) => x.course.subject.localeCompare(y.course.subject, "es"));
    const finals = courses.map((c) => c.final).filter((v): v is number => v !== null);
    return { average: finals.length ? finals.reduce((a, b) => a + b, 0) / finals.length : null, courses };
  }
}
