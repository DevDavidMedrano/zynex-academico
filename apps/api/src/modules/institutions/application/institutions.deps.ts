import type { AuditTrail } from "../../../shared/kernel/audit-trail";
import type { IdGenerator } from "../../../shared/kernel/id-generator";
import type { UnitOfWork } from "../../../shared/kernel/unit-of-work";
import type { InstitutionRepository } from "./ports/institution.repository.port";

export interface InstitutionsDeps {
  repo: InstitutionRepository;
  uow: UnitOfWork;
  audit: AuditTrail;
  ids: IdGenerator;
}
