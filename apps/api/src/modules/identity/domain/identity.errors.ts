import { ConflictError, ForbiddenError, ValidationError } from "../../../shared/kernel/domain-error";

export class InvalidUsernameError extends ValidationError {}
export class WeakPasswordError extends ValidationError {}
export class UsernameTakenError extends ConflictError {
  override readonly code: string = "USERNAME_TAKEN";
}
/** 422 y no 401: un 401 significa «sin sesión» y la web lo usa para volver al inicio de sesión. */
export class InvalidCurrentPasswordError extends ValidationError {
  override readonly code: string = "INVALID_CURRENT_PASSWORD";
}
export class SelfLockoutError extends ConflictError {
  override readonly code: string = "SELF_LOCKOUT";
}

/** La cuenta tiene una contraseña temporal: solo puede cambiarla antes de usar el resto del sistema. */
export class PasswordChangeRequiredError extends ForbiddenError {
  override readonly code: string = "PASSWORD_CHANGE_REQUIRED";
}
