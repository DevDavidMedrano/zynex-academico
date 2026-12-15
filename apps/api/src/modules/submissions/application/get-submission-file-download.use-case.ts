import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { SubmissionsDeps } from "./submissions.deps";
import { submissionForTeacher } from "./teacher-submission-access";
import { fileIdsOfSubmission } from "./to-submission-dto";

/** Descarga temporal de un archivo de una entrega: el alumno dueño o el docente de la clase. */
export class GetSubmissionFileDownloadUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, submissionId: string, fileId: string) {
    let allowed: string[];
    if (actor.role === "student") {
      const s = await this.d.submissions.findById(actor.institutionId, submissionId);
      if (!s || s.studentId !== actor.userId) throw new NotFoundError("Archivo no encontrado.");
      allowed = fileIdsOfSubmission(s);
    } else {
      const { submission } = await submissionForTeacher(this.d, actor, submissionId);
      allowed = submission.versions.flatMap((v) => v.fileIds);
    }
    if (!allowed.includes(fileId)) throw new NotFoundError("Archivo no encontrado.");
    return this.d.files.downloadUrl(actor.institutionId, fileId);
  }
}
