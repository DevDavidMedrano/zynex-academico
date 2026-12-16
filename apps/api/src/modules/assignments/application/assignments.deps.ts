import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { Notifier } from "../../../shared/kernel/notifier";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { AssignmentRepository } from "./ports/assignment.repository.port";
import type {
  AttachmentFiles,
  CourseAccess,
  GradeHooks,
  SubmissionActivity,
  TermAccess,
} from "./ports/collaborators.port";

export interface AssignmentsDeps {
  assignments: AssignmentRepository;
  courses: CourseAccess;
  terms: TermAccess;
  files: AttachmentFiles;
  activity: SubmissionActivity;
  grades: GradeHooks;
  notifier: Notifier;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
}
