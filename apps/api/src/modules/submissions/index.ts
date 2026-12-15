// API pública del módulo de entregas.
export { type Submission, type SubmissionStatus, statusAfterGrading } from "./domain/submission";
export { decideSubmission, studentStatus, teacherCell } from "./domain/submission-policy";
