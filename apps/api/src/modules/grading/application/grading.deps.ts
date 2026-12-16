import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { Notifier } from "../../../shared/kernel/notifier";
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
  notifier: Notifier;
}

/** Aviso al alumno cuando su nota pasa a publicada (no se repite al volver a publicarla). */
export async function notifyPublished(
  d: Pick<GradingDeps, "notifier">,
  institutionId: string,
  studentIds: readonly string[],
  title: string,
): Promise<void> {
  await d.notifier.notify(institutionId, {
    userIds: studentIds,
    text: `Tu calificación de ${title} ya está publicada.`,
    link: "/mis-calificaciones",
  });
}
