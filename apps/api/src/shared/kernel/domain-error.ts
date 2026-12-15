/**
 * Errores de dominio tipados. La capa de presentación los traduce a HTTP en un único lugar
 * (presentation/http/error-handler.ts). `code` es estable y en inglés; `message` va en español para el usuario.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  readonly code: string = "VALIDATION_FAILED";
}

export class NotFoundError extends DomainError {
  readonly code: string = "NOT_FOUND";
}

export class ForbiddenError extends DomainError {
  readonly code: string = "FORBIDDEN";
}

export class ConflictError extends DomainError {
  readonly code: string = "CONFLICT";
}

export class UnauthorizedError extends DomainError {
  readonly code: string = "UNAUTHORIZED";
}

export class RateLimitedError extends DomainError {
  readonly code: string = "RATE_LIMITED";
}
