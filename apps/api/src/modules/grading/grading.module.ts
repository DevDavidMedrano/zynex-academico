import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { Actor } from "../../shared/kernel/actor";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import { GetGradeUseCase } from "./application/get-grade.use-case";
import { GetGradeViewsUseCase } from "./application/get-grade-views.use-case";
import { GetGradebookUseCase } from "./application/get-gradebook.use-case";
import { GetMyGradesUseCase } from "./application/get-my-grades.use-case";
import { ListInboxUseCase } from "./application/list-inbox.use-case";
import { ListRubricTemplatesUseCase } from "./application/list-rubric-templates.use-case";
import type {
  AssignmentReader,
  CoursePort,
  GradingSettings,
  PeopleDirectory,
  SubmissionPort,
} from "./application/ports/collaborators.port";
import { PublishGradesUseCase } from "./application/publish-grades.use-case";
import { RecalculateForRubricUseCase } from "./application/recalculate-for-rubric.use-case";
import { SaveGradeUseCase } from "./application/save-grade.use-case";
import { SaveRubricTemplateUseCase } from "./application/save-rubric-template.use-case";
import { UpdateWeightingUseCase } from "./application/update-weighting.use-case";
import type { RubricCriterion } from "./domain/rubric";
import {
  DrizzleGradeRepository,
  DrizzleRubricTemplateRepository,
  DrizzleWeightingRepository,
} from "./infrastructure/drizzle-grading.repositories";
import { createGradingRoutes } from "./presentation/grading.routes";

export interface GradingModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  assignments: AssignmentReader;
  submissions: SubmissionPort;
  courses: CoursePort;
  people: PeopleDirectory;
  settings: GradingSettings;
}

/** Calificación: notas (borrador/publicada), rúbricas y plantillas, ponderación, concentrado y calificaciones del alumno. */
export function createGradingModule(m: GradingModuleDeps) {
  const grades = new DrizzleGradeRepository(m.dbContext);
  const deps = {
    grades,
    weightings: new DrizzleWeightingRepository(m.dbContext),
    templates: new DrizzleRubricTemplateRepository(m.dbContext),
    assignments: m.assignments,
    submissions: m.submissions,
    courses: m.courses,
    people: m.people,
    settings: m.settings,
    uow: m.dbContext.uow,
    audit: m.audit,
    clock: m.clock,
    ids: m.ids,
  };
  const recalc = new RecalculateForRubricUseCase(deps);
  const gradeViews = new GetGradeViewsUseCase(deps);
  const router = createGradingRoutes({
    guards: m.guards,
    getGrade: new GetGradeUseCase(deps),
    saveGrade: new SaveGradeUseCase(deps),
    publish: new PublishGradesUseCase(deps),
    inbox: new ListInboxUseCase(deps),
    gradebook: new GetGradebookUseCase(deps),
    weighting: new UpdateWeightingUseCase(deps),
    myGrades: new GetMyGradesUseCase(deps),
    listTemplates: new ListRubricTemplatesUseCase(deps),
    saveTemplate: new SaveRubricTemplateUseCase(deps),
  });
  return {
    router,
    api: {
      /** Para actividades: protege la edición y recalcula al cambiar la rúbrica. */
      hooks: {
        hasGrades: (institutionId: string, assignmentId: string) => grades.hasAny(institutionId, assignmentId),
        rubricChanged: (actor: Actor, assignmentId: string, criteria: readonly RubricCriterion[]) =>
          recalc.execute(actor, assignmentId, criteria),
      },
      /** Para entregas: notas con su valor en la escala de la escuela (estado del alumno, tabla y detalle). */
      gradeViews: (actor: Actor, maxByAssignment: ReadonlyMap<string, number>, studentId?: string) =>
        gradeViews.execute(actor, maxByAssignment, studentId),
    },
  };
}
