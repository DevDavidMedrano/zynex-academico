import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

export class InvalidQuizError extends ValidationError {
  override readonly code: string = "INVALID_QUIZ";
}
export class QuizLockedError extends ConflictError {
  override readonly code: string = "QUIZ_LOCKED";
}
export class AttemptNotAllowedError extends ConflictError {
  override readonly code: string = "ATTEMPT_NOT_ALLOWED";
}
export class AttemptClosedError extends ConflictError {
  override readonly code: string = "ATTEMPT_CLOSED";
}
