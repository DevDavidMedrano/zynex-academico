import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

export class NameTakenError extends ConflictError {
  override readonly code: string = "NAME_TAKEN";
}
export class InUseError extends ConflictError {
  override readonly code: string = "IN_USE";
}
export class InvalidTeacherError extends ValidationError {}
export class InvalidStudentError extends ValidationError {}
