import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import type { Submission } from "../domain/submission";
import type { SubmissionsDeps } from "./submissions.deps";

/** Una entrega solo la ve el docente de la clase de su actividad (ajeno → 404). */
export async function submissionForTeacher(d: SubmissionsDeps, actor: Actor, submissionId: string) {
  const submission: Submission | null = await d.submissions.findById(actor.institutionId, submissionId);
  // Un borrador (sin versiones) es privado del alumno: para el docente no existe.
  if (!submission || (submission.versions.length === 0 && submission.status !== "exempt")) {
    throw new NotFoundError("Entrega no encontrada.");
  }
  const { assignment } = await d.assignments.forTeacher(actor, submission.assignmentId);
  return { submission, assignment };
}
