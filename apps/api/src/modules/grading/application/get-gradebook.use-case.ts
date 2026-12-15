import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { categoryOf } from "../../assignments";
import { teacherCell } from "../../submissions";
import { DEFAULT_WEIGHTING, finalGrade, isAtRisk } from "../domain/final-grade";
import { normalizedGrade } from "../domain/grade";
import type { GradingDeps } from "./grading.deps";

/**
 * Concentrado del docente (beta app.js:1180-1218): alumno × actividad visible de la clase (y periodo), con notas en
 * borrador incluidas (solo las ve el docente), marcas EX/SC/NE, final ponderado y seguimiento por promedio.
 */
export class GetGradebookUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, courseId: string, termId?: string) {
    const [course] = await this.d.courses.courses(actor.institutionId, { courseIds: [courseId] });
    if (!course || actor.role !== "teacher" || course.teacherId !== actor.userId) {
      throw new NotFoundError("Clase no encontrada.");
    }
    const now = this.d.clock.now();
    const assignments = (await this.d.assignments.listForCourses(actor.institutionId, [courseId]))
      .filter((a) => this.d.assignments.isVisible(a, now) && (!termId || a.termId === termId))
      .sort((x, y) => x.dueAt.getTime() - y.dueAt.getTime());
    const ids = assignments.map((a) => a.id);
    const [studentIds, subs, grades, weighting, settings] = await Promise.all([
      this.d.courses.enrolledStudentIds(actor.institutionId, courseId),
      this.d.submissions.list(actor.institutionId, { assignmentIds: ids }),
      this.d.grades.list(actor.institutionId, { assignmentIds: ids }),
      this.d.weightings.get(actor.institutionId, courseId),
      this.d.settings.get(actor),
    ]);
    const weights = weighting ?? DEFAULT_WEIGHTING;
    const names = await this.d.people.names(actor.institutionId, studentIds);
    const recipientsOf = new Map<string, Set<string>>();
    for (const a of assignments) {
      recipientsOf.set(
        a.id,
        new Set(
          a.recipients.mode === "group" ? studentIds : a.recipients.studentIds.filter((s) => studentIds.includes(s)),
        ),
      );
    }
    const key = (a: string, s: string) => `${a}|${s}`;
    const gradeOf = new Map(grades.map((g) => [key(g.assignmentId, g.studentId), g]));
    const subOf = new Map(subs.map((s) => [key(s.assignmentId, s.studentId), s]));

    const students = studentIds
      .map((id) => {
        const cells = assignments.map((a) => {
          if (!recipientsOf.get(a.id)?.has(id)) return { assignmentId: a.id, value: null, draft: false, mark: null };
          const s = subOf.get(key(a.id, id)) ?? null;
          const g = gradeOf.get(key(a.id, id));
          if (s?.status === "exempt") return { assignmentId: a.id, value: null, draft: false, mark: "EX" as const };
          if (g && !g.pending) {
            return {
              assignmentId: a.id,
              value: normalizedGrade(g, a.maxPointsMilli, settings.gradeScale),
              draft: !g.published,
              mark: null,
            };
          }
          const visible = s && s.versions.length > 0 ? s : null;
          return { assignmentId: a.id, value: null, draft: false, mark: teacherCell(a, visible, now) };
        });
        const { final } = finalGrade(
          cells.map((c, i) => ({
            category: categoryOf((assignments[i] as (typeof assignments)[number]).kind),
            value: c.value,
          })),
          weights,
        );
        return {
          id,
          fullName: names.get(id)?.fullName ?? "",
          username: names.get(id)?.username ?? "",
          cells,
          final,
          atRisk: isAtRisk(final, settings.riskThreshold),
        };
      })
      .sort((x, y) => x.fullName.localeCompare(y.fullName, "es"));

    const averages = assignments.map((a, i) => {
      const values = students.map((s) => s.cells[i]?.value).filter((v): v is number => v !== null && v !== undefined);
      return { assignmentId: a.id, value: values.length ? values.reduce((x, y) => x + y, 0) / values.length : null };
    });
    return {
      course: { id: course.id, subject: course.subject, group: course.group },
      weighting: weights,
      assignments: assignments.map((a) => ({
        id: a.id,
        title: a.title,
        category: categoryOf(a.kind),
        dueAt: a.dueAt.toISOString(),
        maxPoints: a.maxPointsMilli / 1000,
      })),
      students,
      averages,
    };
  }
}
