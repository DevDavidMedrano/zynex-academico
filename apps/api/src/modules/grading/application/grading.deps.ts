import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type {
  AssignmentReader,
  CoursePort,
  GradingSettings,
  PeopleDirectory,
  SubmissionPort,
} from "./ports/collaborators.port";
import type { GradeRepository, RubricTemplateRepository, WeightingRepository } from "./ports/grade.repository.port";

export interface GradingDeps {
  grades: GradeRepository;
  weightings: WeightingRepository;
  templates: RubricTemplateRepository;
  assignments: AssignmentReader;
  submissions: SubmissionPort;
  courses: CoursePort;
  people: PeopleDirectory;
  settings: GradingSettings;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
}
