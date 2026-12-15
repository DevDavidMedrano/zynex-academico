import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { applySettingsChanges, type InstitutionSettings, type SettingsChanges } from "../domain/institution-settings";
import { InvalidSettingsError } from "../domain/institutions.errors";
import type { InstitutionsDeps } from "./institutions.deps";

export class UpdateInstitutionSettingsUseCase {
  constructor(private readonly d: InstitutionsDeps) {}

  async execute(actor: Actor, changes: SettingsChanges): Promise<InstitutionSettings> {
    assertRole(actor, "institution_admin");
    return this.d.uow.run(async () => {
      const current = await this.d.repo.getSettings(actor.institutionId);
      if (!current) throw new NotFoundError("Institución no encontrada.");
      if (changes.currentTermId && !(await this.d.repo.findTerm(actor.institutionId, changes.currentTermId))) {
        throw new InvalidSettingsError("El periodo actual no existe.");
      }
      const next = applySettingsChanges(current, changes);
      await this.d.repo.saveSettings(next);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: "institution.settings_updated",
        entityType: "institution",
        entityId: actor.institutionId,
        details: { changes, gradeScale: { from: current.gradeScale, to: next.gradeScale } },
      });
      return next;
    });
  }
}
