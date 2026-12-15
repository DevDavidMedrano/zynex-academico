import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

export class InvalidSettingsError extends ValidationError {}
export class InvalidTermError extends ValidationError {}
export class TermInUseError extends ConflictError {
  override readonly code: string = "TERM_IN_USE";
}
export class TermNameTakenError extends ConflictError {
  override readonly code: string = "NAME_TAKEN";
}
