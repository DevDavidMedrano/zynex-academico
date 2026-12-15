import type { Actor } from "../../../shared/kernel/actor";
import type { SubmissionsDeps } from "./submissions.deps";
import { submissionForTeacher } from "./teacher-submission-access";
import { toSubmissionDto } from "./to-submission-dto";

/** Revisión de una entrega por el docente: versiones (sin el borrador del alumno) y archivos. */
export class GetTeacherSubmissionUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, submissionId: string) {
    const { submission } = await submissionForTeacher(this.d, actor, submissionId);
    const files = await this.d.files.infoByIds(
      actor.institutionId,
      submission.versions.flatMap((v) => v.fileIds),
    );
    const names = await this.d.directory.names(actor.institutionId, [submission.studentId]);
    const student = names.get(submission.studentId);
    return {
      ...toSubmissionDto({ ...submission, draft: null }, files),
      assignmentId: submission.assignmentId,
      student: { id: submission.studentId, fullName: student?.fullName ?? "", username: student?.username ?? "" },
    };
  }
}
