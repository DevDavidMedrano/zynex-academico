import { ConflictError, ValidationError } from "../../../shared/kernel/domain-error";

/** La regla de entrega no permite enviar ahora; `details.reason` dice por qué (estable para la interfaz). */
export class SubmissionBlockedError extends ConflictError {
  override readonly code: string = "SUBMISSION_BLOCKED";
}
export class EmptySubmissionError extends ValidationError {
  override readonly code: string = "EMPTY_SUBMISSION";
}
export class InvalidSubmissionError extends ValidationError {}
