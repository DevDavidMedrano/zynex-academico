// API pública del módulo de entregas.
export type { Submission, SubmissionStatus } from "./domain/submission";
export { decideSubmission, studentStatus, teacherCell } from "./domain/submission-policy";
