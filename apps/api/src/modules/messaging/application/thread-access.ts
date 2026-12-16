import type { Actor } from "../../../shared/kernel/actor";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { canUseThread } from "../domain/messaging";
import type { MessagingDeps } from "./messaging.deps";

/** Hilo (clase, alumno) accesible para el usuario; ajeno → 404. */
export async function threadFor(d: MessagingDeps, actor: Actor, courseId: string, studentId: string) {
  const [course] = await d.collab.courses(actor.institutionId, { courseIds: [courseId] });
  const enrolled = course ? await d.collab.isEnrolled(actor.institutionId, courseId, studentId) : false;
  if (!course || !canUseThread(actor, course, studentId, enrolled))
    throw new NotFoundError("Conversación no encontrada.");
  return course;
}
