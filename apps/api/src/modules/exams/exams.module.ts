import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { JobScheduler } from "../../shared/kernel/job-scheduler";
import type { Logger } from "../../shared/kernel/logger";
import type { Randomizer } from "../../shared/kernel/randomizer";
import type { RateLimiter } from "../../shared/kernel/rate-limiter";
import { AttemptFinalizer } from "./application/attempt-finalizer";
import { AutoSubmitUseCase } from "./application/auto-submit.use-case";
import { DeleteExamUseCase } from "./application/delete-exam.use-case";
import { ExportExamResultsUseCase } from "./application/export-exam-results.use-case";
import { GetAttemptReviewUseCase } from "./application/get-attempt-review.use-case";
import { GetStudentExamUseCase } from "./application/get-student-exam.use-case";
import { GetTeacherExamUseCase } from "./application/get-teacher-exam.use-case";
import { ListExamResultsUseCase } from "./application/list-exam-results.use-case";
import { ListStudentExamsUseCase } from "./application/list-student-exams.use-case";
import { ListTeacherExamsUseCase } from "./application/list-teacher-exams.use-case";
import type {
  ExamAssignments,
  ExamCourses,
  ExamGrades,
  ExamPeople,
  ExamSubmissions,
} from "./application/ports/collaborators.port";
import { ReviewAttemptUseCase } from "./application/review-attempt.use-case";
import { SaveAnswersUseCase } from "./application/save-answers.use-case";
import { SaveExamUseCase } from "./application/save-exam.use-case";
import { StartAttemptUseCase } from "./application/start-attempt.use-case";
import { SubmitAttemptUseCase } from "./application/submit-attempt.use-case";
import { SweepExpiredAttemptsUseCase } from "./application/sweep-expired-attempts.use-case";
import { DrizzleAttemptRepository, DrizzleQuizRepository } from "./infrastructure/drizzle-exams.repositories";
import { createExamsRoutes } from "./presentation/exams.routes";

export interface ExamsModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  jobs: JobScheduler;
  random: Randomizer;
  rateLimiter: RateLimiter;
  assignments: ExamAssignments;
  submissions: ExamSubmissions;
  grades: ExamGrades;
  courses: ExamCourses;
  people: ExamPeople;
  logger: Logger;
}

/** Exámenes en línea: cuestionario, intentos con reloj del servidor, envío automático y calificación automática. */
export function createExamsModule(m: ExamsModuleDeps) {
  const deps = {
    quizzes: new DrizzleQuizRepository(m.dbContext),
    attempts: new DrizzleAttemptRepository(m.dbContext),
    assignments: m.assignments,
    submissions: m.submissions,
    grades: m.grades,
    courses: m.courses,
    people: m.people,
    jobs: m.jobs,
    random: m.random,
    rateLimiter: m.rateLimiter,
    uow: m.dbContext.uow,
    audit: m.audit,
    clock: m.clock,
    ids: m.ids,
  };
  const finalizer = new AttemptFinalizer(deps);
  const autoSubmit = new AutoSubmitUseCase(deps, finalizer);
  const sweep = new SweepExpiredAttemptsUseCase(deps, autoSubmit, m.logger);
  const results = new ListExamResultsUseCase(deps);
  const router = createExamsRoutes({
    guards: m.guards,
    list: new ListTeacherExamsUseCase(deps),
    save: new SaveExamUseCase(deps),
    get: new GetTeacherExamUseCase(deps),
    remove: new DeleteExamUseCase(deps),
    results,
    exportResults: new ExportExamResultsUseCase(deps, results),
    review: new GetAttemptReviewUseCase(deps),
    grade: new ReviewAttemptUseCase(deps, finalizer),
    listMine: new ListStudentExamsUseCase(deps),
    getMine: new GetStudentExamUseCase(deps, finalizer),
    start: new StartAttemptUseCase(deps, finalizer),
    saveAnswers: new SaveAnswersUseCase(deps, finalizer),
    submit: new SubmitAttemptUseCase(deps, finalizer),
  });
  return {
    router,
    /** Para los trabajos programados (los registra index.ts). */
    jobs: {
      autoSubmit: (institutionId: string, attemptId: string) => autoSubmit.execute(institutionId, attemptId),
      sweep: () => sweep.execute(),
    },
  };
}
