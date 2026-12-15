import { fromMilli } from "../../../shared/kernel/decimal";
import { type Assignment, categoryOf } from "../domain/assignment";
import type { CourseRef, FileInfo } from "./ports/collaborators.port";

/**
 * Lo que el alumno puede ver de una actividad. Lista explícita de campos permitidos: un campo nuevo del docente
 * (destinatarios, publicación, notas privadas…) nunca llega al alumno por accidente.
 */
export function toStudentAssignmentDto(a: Assignment, course: CourseRef, files: FileInfo[]) {
  return {
    id: a.id,
    course: { id: course.id, subject: course.subject, group: course.group },
    termId: a.termId,
    kind: a.kind,
    category: categoryOf(a.kind),
    title: a.title,
    instructions: a.instructions,
    availableFrom: a.availableFrom.toISOString(),
    dueAt: a.dueAt.toISOString(),
    closesAt: a.closesAt?.toISOString() ?? null,
    submissionModes: a.submissionModes,
    maxAttempts: a.maxAttempts,
    latePolicy: a.latePolicy,
    latePenaltyPct: a.latePenaltyPct,
    evaluation: a.evaluation,
    maxPoints: fromMilli(a.maxPointsMilli),
    // El alumno ve la rúbrica antes de entregar (beta app.js:627).
    rubric:
      a.rubric?.map((c) => ({ id: c.id, name: c.name, description: c.description, max: fromMilli(c.maxMilli) })) ??
      null,
    links: a.links,
    files,
  };
}

export type StudentAssignmentView = ReturnType<typeof toStudentAssignmentDto>;
