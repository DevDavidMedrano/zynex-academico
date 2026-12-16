import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { Notifier } from "../../shared/kernel/notifier";
import type { RateLimiter } from "../../shared/kernel/rate-limiter";
import { GetMyAssignmentUseCase } from "./application/get-my-assignment.use-case";
import { GetRosterUseCase } from "./application/get-roster.use-case";
import { GetSubmissionFileDownloadUseCase } from "./application/get-submission-file-download.use-case";
import { GetTeacherSubmissionUseCase } from "./application/get-teacher-submission.use-case";
import { ListMyAssignmentsUseCase } from "./application/list-my-assignments.use-case";
import type {
  AssignmentGate,
  GradeLookup,
  StudentDirectory,
  SubmissionFiles,
  SubmissionLimits,
} from "./application/ports/collaborators.port";
import { RecordQuizVersionUseCase } from "./application/record-quiz-version.use-case";
import { RequestRevisionUseCase } from "./application/request-revision.use-case";
import { SaveDraftUseCase } from "./application/save-draft.use-case";
import { SetExemptionUseCase } from "./application/set-exemption.use-case";
import { SubmitAssignmentUseCase } from "./application/submit-assignment.use-case";
import { DrizzleSubmissionRepository } from "./infrastructure/drizzle-submission.repository";
import { createSubmissionsRoutes } from "./presentation/submissions.routes";

export interface SubmissionsModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  assignments: AssignmentGate;
  files: SubmissionFiles;
  directory: StudentDirectory;
  limits: SubmissionLimits;
  grades: GradeLookup;
  rateLimiter: RateLimiter;
  notifier: Notifier;
}

/** Entregas: borrador, envío con folio y versiones, corrección solicitada y exentos. */
export function createSubmissionsModule(m: SubmissionsModuleDeps) {
  const repo = new DrizzleSubmissionRepository(m.dbContext);
  const deps = {
    submissions: repo,
    assignments: m.assignments,
    files: m.files,
    directory: m.directory,
    limits: m.limits,
    grades: m.grades,
    uow: m.dbContext.uow,
    audit: m.audit,
    clock: m.clock,
    ids: m.ids,
    rateLimiter: m.rateLimiter,
    notifier: m.notifier,
  };
  const recordQuizVersion = new RecordQuizVersionUseCase(deps);
  const router = createSubmissionsRoutes({
    guards: m.guards,
    listMine: new ListMyAssignmentsUseCase(deps),
    getMine: new GetMyAssignmentUseCase(deps),
    saveDraft: new SaveDraftUseCase(deps),
    submit: new SubmitAssignmentUseCase(deps),
    roster: new GetRosterUseCase(deps),
    getSubmission: new GetTeacherSubmissionUseCase(deps),
    requestRevision: new RequestRevisionUseCase(deps),
    setExemption: new SetExemptionUseCase(deps),
    download: new GetSubmissionFileDownloadUseCase(deps),
  });
  return {
    router,
    /** Para actividades: conteos de la lista del docente y si hay entregas (bloqueos de edición y borrado). */
    api: {
      stats: (institutionId: string, assignmentIds: readonly string[]) => repo.stats(institutionId, assignmentIds),
      hasSubmissions: (institutionId: string, assignmentId: string) => repo.hasAny(institutionId, assignmentId),
      hasSentVersions: async (institutionId: string, assignmentId: string) =>
        (await repo.studentsWithVersions(institutionId, assignmentId)).length > 0,
      studentsWithVersions: (institutionId: string, assignmentId: string) =>
        repo.studentsWithVersions(institutionId, assignmentId),
      exemptStudents: async (institutionId: string, assignmentId: string) =>
        (await repo.list(institutionId, { assignmentIds: [assignmentId] }))
          .filter((s) => s.status === "exempt")
          .map((s) => s.studentId),
      /** Para exámenes: versión con folio de un intento enviado. */
      recordQuizVersion: (
        institutionId: string,
        input: { assignmentId: string; studentId: string; attemptId: string; late: boolean; submittedAt: Date },
      ) => recordQuizVersion.execute(institutionId, input),
      /** Para calificación: entregas (con versiones) y el estado que cambia al calificar. */
      list: (institutionId: string, filter: { assignmentIds: readonly string[]; studentId?: string }) =>
        repo.list(institutionId, filter),
      setStatus: (institutionId: string, submissionId: string, status: "in_review" | "graded") =>
        repo.setStatus(institutionId, submissionId, status),
    },
  };
}
