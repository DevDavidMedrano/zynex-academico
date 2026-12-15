import { fromMilli } from "../../../shared/kernel/decimal";
import { type Assignment, categoryOf, isVisible } from "../domain/assignment";
import type { CourseRef, FileInfo } from "./ports/collaborators.port";

export function toAssignmentDto(a: Assignment, course: CourseRef, files: FileInfo[], now: Date) {
  return {
    id: a.id,
    course: { id: course.id, subject: course.subject, group: course.group },
    termId: a.termId,
    kind: a.kind,
    category: categoryOf(a.kind),
    title: a.title,
    instructions: a.instructions,
    publication: a.publication,
    publishAt: a.publishAt?.toISOString() ?? null,
    visible: isVisible(a, now),
    availableFrom: a.availableFrom.toISOString(),
    dueAt: a.dueAt.toISOString(),
    closesAt: a.closesAt?.toISOString() ?? null,
    submissionModes: a.submissionModes,
    maxAttempts: a.maxAttempts,
    latePolicy: a.latePolicy,
    latePenaltyPct: a.latePenaltyPct,
    recipients: a.recipients,
    evaluation: a.evaluation,
    maxPoints: fromMilli(a.maxPointsMilli),
    rubric:
      a.rubric?.map((c) => ({ id: c.id, name: c.name, description: c.description, max: fromMilli(c.maxMilli) })) ??
      null,
    links: a.links,
    files,
  };
}

export type AssignmentDto = ReturnType<typeof toAssignmentDto>;
