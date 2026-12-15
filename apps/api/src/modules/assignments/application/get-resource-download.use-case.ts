import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { AssignmentAccess } from "./assignment-access";
import type { AssignmentsDeps } from "./assignments.deps";

/** Descarga temporal de un archivo de apoyo: el docente de la clase o un alumno destinatario. */
export class GetResourceDownloadUseCase {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
  ) {}

  async execute(actor: Actor, assignmentId: string, fileId: string) {
    if (actor.role === "student") await this.access.forStudent(actor, assignmentId);
    else await this.access.forTeacher(actor, assignmentId);
    const ids = (await this.d.assignments.fileIds(actor.institutionId, [assignmentId])).get(assignmentId) ?? [];
    if (!ids.includes(fileId)) throw new NotFoundError("Archivo no encontrado.");
    return this.d.files.downloadUrl(actor.institutionId, fileId);
  }
}
