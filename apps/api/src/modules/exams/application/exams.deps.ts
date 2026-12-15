import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { Clock } from "../../../shared/kernel/clock";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { JobScheduler } from "../../../shared/kernel/job-scheduler";
import type { Randomizer } from "../../../shared/kernel/randomizer";
import type { RateLimiter } from "../../../shared/kernel/rate-limiter";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { ExamAssignments, ExamCourses, ExamGrades, ExamPeople, ExamSubmissions } from "./ports/collaborators.port";
import type { AttemptRepository, QuizRepository } from "./ports/exam.repository.port";

export interface ExamsDeps {
  quizzes: QuizRepository;
  attempts: AttemptRepository;
  assignments: ExamAssignments;
  submissions: ExamSubmissions;
  grades: ExamGrades;
  courses: ExamCourses;
  people: ExamPeople;
  jobs: JobScheduler;
  random: Randomizer;
  rateLimiter: RateLimiter;
  uow: UnitOfWork;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
}

/** Nombre del trabajo de envío automático (debe coincidir con la cola registrada por la infraestructura). */
export const EXAM_AUTO_SUBMIT_JOB = "exam-auto-submit";
