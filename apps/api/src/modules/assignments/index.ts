// API pública del módulo de actividades.
export type { CourseAccess, CourseRef, GradeHooks, SubmissionActivity } from "./application/ports/collaborators.port";
export type { AssignmentInput } from "./application/save-assignment.use-case";
export type { AssignmentDto } from "./application/to-assignment-dto";
export type { StudentAssignmentView } from "./application/to-student-assignment-dto";
export { type Assignment, type AssignmentCriterion, categoryOf, isInPersonOnly } from "./domain/assignment";
