import type { Actor } from "../../../shared/kernel/actor";
import { decideSubmission, effectiveDueAt, studentStatus } from "../domain/submission-policy";
import type { SubmissionsDeps } from "./submissions.deps";
import { fileIdsOfSubmission, toSubmissionDto } from "./to-submission-dto";

/** Detalle de una actividad para el alumno: instrucciones, su entrega (borrador y versiones) y si puede enviar ahora. */
export class GetMyAssignmentUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, assignmentId: string) {
    const { assignment, view } = await this.d.assignments.forStudent(actor, assignmentId);
    const s = await this.d.submissions.findOne(actor.institutionId, assignmentId, actor.userId);
    const files = await this.d.files.infoByIds(actor.institutionId, fileIdsOfSubmission(s));
    const now = this.d.clock.now();
    return {
      assignment: view,
      status: studentStatus(assignment, s, now),
      effectiveDueAt: effectiveDueAt(assignment, s).toISOString(),
      submission: s ? toSubmissionDto(s, files) : null,
      decision: decideSubmission(assignment, s, now),
    };
  }
}
