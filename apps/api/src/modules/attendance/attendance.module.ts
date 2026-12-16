import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { Clock } from "../../shared/kernel/clock";
import { GetCourseAttendanceUseCase } from "./application/get-course-attendance.use-case";
import { GetMyAttendanceUseCase } from "./application/get-my-attendance.use-case";
import { GetRollCallUseCase } from "./application/get-roll-call.use-case";
import type { AttendanceCollaborators } from "./application/ports/attendance.port";
import { SaveRollCallUseCase } from "./application/save-roll-call.use-case";
import { DrizzleAttendanceRepository } from "./infrastructure/drizzle-attendance.repository";
import { createAttendanceRoutes } from "./presentation/attendance.routes";

export interface AttendanceModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  clock: Clock;
  collab: AttendanceCollaborators;
}

/** Asistencia: pase de lista por clase y día, resúmenes por periodo y vista del alumno. */
export function createAttendanceModule(m: AttendanceModuleDeps) {
  const attendance = new DrizzleAttendanceRepository(m.dbContext);
  const deps = { attendance, collab: m.collab, uow: m.dbContext.uow, audit: m.audit, clock: m.clock };
  const router = createAttendanceRoutes({
    guards: m.guards,
    getRollCall: new GetRollCallUseCase(deps),
    saveRollCall: new SaveRollCallUseCase(deps),
    courseSummary: new GetCourseAttendanceUseCase(deps),
    mine: new GetMyAttendanceUseCase(deps),
  });
  return {
    router,
    /** Para reportes (5b): registros de varias clases en un rango. */
    api: { records: attendance.list.bind(attendance) },
  };
}
