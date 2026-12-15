// API pública del módulo de actividades.
export type { CourseAccess, CourseRef, SubmissionActivity } from "./application/ports/collaborators.port";
export type { StudentAssignmentView } from "./application/to-student-assignment-dto";
export { type Assignment, isInPersonOnly } from "./domain/assignment";
