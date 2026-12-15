import type { Actor } from "../../../../shared/kernel/actor";
import type { UploadLimits } from "../../domain/file-rules";

/** Límites de archivos de la escuela (los configura el administrador en el módulo de la institución). */
export interface UploadLimitsProvider {
  get(actor: Actor): Promise<UploadLimits>;
}
