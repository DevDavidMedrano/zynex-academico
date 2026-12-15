import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { CatalogRepository, CourseRepository } from "./ports/academic.repository.port";
import type { UserDirectory } from "./ports/user-directory.port";

export interface AcademicDeps {
  catalog: CatalogRepository;
  courses: CourseRepository;
  directory: UserDirectory;
  uow: UnitOfWork;
  audit: AuditTrail;
  ids: IdGenerator;
}

export const KIND_LABEL = { group: "grupo", subject: "materia" } as const;
