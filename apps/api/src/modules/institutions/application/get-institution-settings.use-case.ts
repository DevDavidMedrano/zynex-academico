import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { InstitutionSettings } from "../domain/institution-settings";
import type { InstitutionRepository } from "./ports/institution.repository.port";

/** Cualquier usuario de la escuela la necesita (escala, mínimo aprobatorio, terminología, límites de archivos). */
export class GetInstitutionSettingsUseCase {
  constructor(private readonly repo: InstitutionRepository) {}

  async execute(actor: Actor): Promise<InstitutionSettings> {
    const settings = await this.repo.getSettings(actor.institutionId);
    if (!settings) throw new NotFoundError("Institución no encontrada.");
    return settings;
  }
}
