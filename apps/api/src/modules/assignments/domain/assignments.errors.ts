import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

export class InvalidAssignmentError extends ValidationError {
  override readonly code: string = "INVALID_ASSIGNMENT";
}
export class AssignmentLockedError extends ConflictError {
  override readonly code: string = "ASSIGNMENT_LOCKED";
}
