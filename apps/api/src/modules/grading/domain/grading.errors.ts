import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

export class InvalidGradeError extends ValidationError {
  override readonly code: string = "INVALID_GRADE";
}
export class InvalidWeightingError extends ValidationError {
  override readonly code: string = "INVALID_WEIGHTING";
}
export class GradeNotAllowedError extends ConflictError {
  override readonly code: string = "GRADE_NOT_ALLOWED";
}
