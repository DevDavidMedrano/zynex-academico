// API pública del módulo de actividades.
export type { CourseAccess, CourseRef, GradeHooks, SubmissionActivity } from "./application/ports/collaborators.port";
export type { StudentAssignmentView } from "./application/to-student-assignment-dto";
export { type Assignment, type AssignmentCriterion, categoryOf, isInPersonOnly } from "./domain/assignment";
