import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { Actor } from "../../shared/kernel/actor";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import type { Notifier } from "../../shared/kernel/notifier";
import { AssignmentAccess } from "./application/assignment-access";
import { AssignmentNotices } from "./application/assignment-notices";
import { DeleteAssignmentUseCase } from "./application/delete-assignment.use-case";
import { GetResourceDownloadUseCase } from "./application/get-resource-download.use-case";
import { GetTeacherAssignmentUseCase } from "./application/get-teacher-assignment.use-case";
import { ListTeacherAssignmentsUseCase } from "./application/list-teacher-assignments.use-case";
import type {
  AttachmentFiles,
  CourseAccess,
  GradeHooks,
  SubmissionActivity,
  TermAccess,
} from "./application/ports/collaborators.port";
import { type AssignmentInput, SaveAssignmentUseCase } from "./application/save-assignment.use-case";
import { toStudentAssignmentDto } from "./application/to-student-assignment-dto";
import { isVisible } from "./domain/assignment";
import { DrizzleAssignmentRepository } from "./infrastructure/drizzle-assignment.repository";
import { createAssignmentsRoutes } from "./presentation/assignments.routes";

export interface AssignmentsModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  ids: IdGenerator;
  courses: CourseAccess;
  terms: TermAccess;
  files: AttachmentFiles;
  activity: SubmissionActivity;
  grades: GradeHooks;
  notifier: Notifier;
}

/** Actividades de una clase: creación, publicación (inmediata, programada o borrador), destinatarios y material de apoyo. */
export function createAssignmentsModule(m: AssignmentsModuleDeps) {
  const deps = {
    assignments: new DrizzleAssignmentRepository(m.dbContext),
    courses: m.courses,
    terms: m.terms,
    files: m.files,
    activity: m.activity,
    grades: m.grades,
    notifier: m.notifier,
    uow: m.dbContext.uow,
    audit: m.audit,
    clock: m.clock,
    ids: m.ids,
  };
  const access = new AssignmentAccess(deps);
  const notices = new AssignmentNotices(deps, access);
  const save = new SaveAssignmentUseCase(deps, access, notices);
  const getTeacherAssignment = new GetTeacherAssignmentUseCase(deps, access);
  const remove = new DeleteAssignmentUseCase(deps, access);
  const router = createAssignmentsRoutes({
    guards: m.guards,
    list: new ListTeacherAssignmentsUseCase(deps),
    get: getTeacherAssignment,
    save,
    remove,
    download: new GetResourceDownloadUseCase(deps, access),
  });
  return {
    router,
    /** Para el módulo de entregas: autorización y lectura de actividades. */
    api: {
      forTeacher: (actor: Actor, id: string) => access.forTeacher(actor, id),
      listForStudent: (actor: Actor, courseId?: string) => access.listForStudent(actor, courseId),
      recipientIds: (institutionId: string, assignmentId: string) =>
        access.recipientIdsById(institutionId, assignmentId),
      listForCourses: (institutionId: string, courseIds: readonly string[]) =>
        deps.assignments.list(institutionId, { courseIds }),
      isVisible,
      /** Trabajo programado: anuncios de publicación programada y recordatorios de 24 h. */
      noticesSweep: () => notices.sweep(m.clock.now()),
      /** Para exámenes: crear, editar y borrar la actividad de tipo examen en línea. */
      saveQuiz: (actor: Actor, input: AssignmentInput, id?: string) =>
        save.execute(actor, input, id, { fromExams: true }),
      deleteQuiz: (actor: Actor, id: string) => remove.execute(actor, id, { fromExams: true }),
      teacherDto: (actor: Actor, id: string) => getTeacherAssignment.execute(actor, id),
      /** Solo para trabajos programados (sin sesión): la institución viene del propio registro del trabajo. */
      findForJob: (institutionId: string, id: string) => deps.assignments.findById(institutionId, id),
      /** Actividad para el alumno con su vista permitida (incluye el material de apoyo). */
      forStudent: async (actor: Actor, id: string) => {
        const { assignment, course } = await access.forStudent(actor, id);
        const fileIds = (await deps.assignments.fileIds(actor.institutionId, [id])).get(id) ?? [];
        const info = await deps.files.infoByIds(actor.institutionId, fileIds);
        const view = toStudentAssignmentDto(
          assignment,
          course,
          fileIds.flatMap((f) => info.get(f) ?? []),
        );
        return { assignment, course, view };
      },
    },
  };
}
