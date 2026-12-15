import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import { DeleteTermUseCase } from "./application/delete-term.use-case";
import { GetInstitutionSettingsUseCase } from "./application/get-institution-settings.use-case";
import { ListTermsUseCase } from "./application/list-terms.use-case";
import { SaveTermUseCase } from "./application/save-term.use-case";
import { UpdateInstitutionSettingsUseCase } from "./application/update-institution-settings.use-case";
import { DrizzleInstitutionRepository } from "./infrastructure/drizzle-institution.repository";
import { createInstitutionsRoutes } from "./presentation/institutions.routes";

export interface InstitutionsModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  ids: IdGenerator;
}

/** Configuración de la escuela (escala, mínimo, umbrales, archivos) y periodos. */
export function createInstitutionsModule({ dbContext, guards, audit, ids }: InstitutionsModuleDeps) {
  const repo = new DrizzleInstitutionRepository(dbContext);
  const deps = { repo, uow: dbContext.uow, audit, ids };
  const getSettings = new GetInstitutionSettingsUseCase(repo);
  const router = createInstitutionsRoutes({
    guards,
    getSettings,
    updateSettings: new UpdateInstitutionSettingsUseCase(deps),
    listTerms: new ListTermsUseCase(repo),
    saveTerm: new SaveTermUseCase(deps),
    deleteTerm: new DeleteTermUseCase(deps),
  });
  const listTerms = new ListTermsUseCase(repo);
  return { router, api: { getSettings, listTerms } };
}
