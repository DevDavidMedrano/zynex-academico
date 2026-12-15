// API pública del módulo de exámenes.
export { EXAM_AUTO_SUBMIT_JOB } from "./application/exams.deps";
export { attemptDeadline, canRevealAnswers, examClosesAt, isLateStart } from "./domain/attempt";
export type { Question, QuizSettings } from "./domain/quiz";
export { scoreAttempt, scoreQuestion } from "./domain/scoring";
