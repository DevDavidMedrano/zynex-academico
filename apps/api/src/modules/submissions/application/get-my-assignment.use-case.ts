import type { Actor } from "../../../shared/kernel/actor";
import { decideSubmission, effectiveDueAt, studentStatus } from "../domain/submission-policy";
import { gradeInfo, hasCurrentGrade } from "./grade-status";
import type { SubmissionsDeps } from "./submissions.deps";
import { fileIdsOfSubmission, toSubmissionDto } from "./to-submission-dto";

/**
 * Detalle de una actividad para el alumno: instrucciones, su entrega (borrador y versiones), si puede enviar ahora y su
 * nota **publicada** con retroalimentación (nunca borradores, la observación privada ni la nota de un exento).
 */
export class GetMyAssignmentUseCase {
  constructor(private readonly d: SubmissionsDeps) {}

  async execute(actor: Actor, assignmentId: string) {
    const { assignment, view } = await this.d.assignments.forStudent(actor, assignmentId);
    const s = await this.d.submissions.findOne(actor.institutionId, assignmentId, actor.userId);
    const files = await this.d.files.infoByIds(actor.institutionId, fileIdsOfSubmission(s));
    const [gradeView] = await this.d.grades.views(
      actor,
      new Map([[assignment.id, assignment.maxPointsMilli]]),
      actor.userId,
    );
    const visibleGrade = gradeView?.published && !gradeView.exempt ? gradeView : undefined;
    const now = this.d.clock.now();
    return {
      assignment: view,
      status: studentStatus(assignment, s, now, gradeInfo(gradeView, { includeDrafts: false })),
      effectiveDueAt: effectiveDueAt(assignment, s).toISOString(),
      submission: s ? toSubmissionDto(s, files) : null,
      decision: decideSubmission(assignment, s, now, hasCurrentGrade(gradeView)),
      grade: visibleGrade
        ? {
            value: visibleGrade.value,
            qualitativeLevel: visibleGrade.qualitativeLevel,
            penaltyPct: visibleGrade.penaltyPct,
            feedback: visibleGrade.feedback,
            rubricScores: visibleGrade.rubricScores,
            inRevision: s?.status === "revision_requested" || visibleGrade.stale,
          }
        : null,
    };
  }
}
