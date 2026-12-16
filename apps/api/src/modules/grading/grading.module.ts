import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { Actor } from "../../shared/kernel/actor";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { Notifier } from "../../shared/kernel/notifier";
import { ExportGradebookUseCase } from "./application/export-gradebook.use-case";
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
import { type QuizGradeInput, SaveQuizGradeUseCase } from "./application/save-quiz-grade.use-case";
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
  notifier: Notifier;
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
    notifier: m.notifier,
  };
  const recalc = new RecalculateForRubricUseCase(deps);
  const gradebook = new GetGradebookUseCase(deps);
  const gradeViews = new GetGradeViewsUseCase(deps);
  const quizGrade = new SaveQuizGradeUseCase(deps);
  const router = createGradingRoutes({
    guards: m.guards,
    getGrade: new GetGradeUseCase(deps),
    saveGrade: new SaveGradeUseCase(deps),
    publish: new PublishGradesUseCase(deps),
    inbox: new ListInboxUseCase(deps),
    gradebook,
    exportGradebook: new ExportGradebookUseCase(deps, gradebook),
    weighting: new UpdateWeightingUseCase(deps),
    myGrades: new GetMyGradesUseCase(deps),
    listTemplates: new ListRubricTemplatesUseCase(deps),
    saveTemplate: new SaveRubricTemplateUseCase(deps),
  });
  return {
    router,
    api: {
      /** Para reportes: el mismo concentrado (final ponderado) que ve el docente. */
      gradebook: (actor: Actor, courseId: string, termId?: string) => gradebook.execute(actor, courseId, termId),
      /** Para actividades: protege la edición y recalcula al cambiar la rúbrica. */
      hooks: {
        hasGrades: (institutionId: string, assignmentId: string) => grades.hasAny(institutionId, assignmentId),
        rubricChanged: (actor: Actor, assignmentId: string, criteria: readonly RubricCriterion[]) =>
          recalc.execute(actor, assignmentId, criteria),
      },
      /** Para entregas: notas con su valor en la escala de la escuela (estado del alumno, tabla y detalle). */
      /** Para exámenes: guarda la nota del mejor intento (pendiente si hay preguntas por revisar). */
      /** Para exámenes: nota del docente (incluye borrador y observación privada). */
      teacherGrade: async (institutionId: string, assignmentId: string, studentId: string) => {
        const g = await grades.findOne(institutionId, assignmentId, studentId);
        return g
          ? {
              feedback: g.feedback,
              privateNote: g.privateNote,
              published: g.published,
              pending: g.pending,
              gradedBy: g.gradedBy,
            }
          : null;
      },
      saveQuizGrade: (institutionId: string, actor: Pick<Actor, "userId">, input: QuizGradeInput, at: Date) =>
        quizGrade.execute(institutionId, actor, input, at),
      gradeViews: (actor: Actor, maxByAssignment: ReadonlyMap<string, number>, studentId?: string) =>
        gradeViews.execute(actor, maxByAssignment, studentId),
    },
  };
}
