import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { Notifier } from "../../../shared/kernel/notifier";
import type { RateLimiter } from "../../../shared/kernel/rate-limiter";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type {
  AssignmentGate,
  GradeLookup,
  StudentDirectory,
  SubmissionFiles,
  SubmissionLimits,
} from "./ports/collaborators.port";
import type { SubmissionRepository } from "./ports/submission.repository.port";

export interface SubmissionsDeps {
  submissions: SubmissionRepository;
  assignments: AssignmentGate;
  files: SubmissionFiles;
  directory: StudentDirectory;
  limits: SubmissionLimits;
  grades: GradeLookup;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  rateLimiter: RateLimiter;
  notifier: Notifier;
}

/** Envíos por alumno y actividad por minuto (con intentos ilimitados evita miles de versiones y folios). */
export const SUBMISSIONS_PER_MINUTE = 5;
