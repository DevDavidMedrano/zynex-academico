import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { toMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import {
  type Assignment,
  type AssignmentKind,
  assertValidAssignment,
  type LatePolicy,
  type Publication,
  type SubmissionMode,
} from "../domain/assignment";
import { AssignmentLockedError, InvalidAssignmentError } from "../domain/assignments.errors";
import type { AssignmentAccess } from "./assignment-access";
import type { AssignmentsDeps } from "./assignments.deps";
import { type AssignmentDto, toAssignmentDto } from "./to-assignment-dto";

export interface AssignmentInput {
  courseId: string;
  termId: string;
  kind: AssignmentKind;
  title: string;
  instructions: string;
  publication: Publication;
  publishAt: string | null;
  availableFrom: string;
  dueAt: string;
  closesAt: string | null;
  submissionModes: SubmissionMode[];
  maxAttempts: number;
  latePolicy: LatePolicy;
  latePenaltyPct: number;
  recipients: { mode: "group" } | { mode: "students"; studentIds: string[] };
  evaluation: "numeric" | "qualitative";
  maxPoints: number;
  links: { title: string; url: string }[];
  fileIds: string[];
}

/**
 * Crea (sin `id`) o edita una actividad de una clase del docente. Con entregas ya existentes no se puede cambiar de clase,
 * volver a borrador ni cambiar los puntos o el tipo de evaluación (protege entregas y futuras notas).
 */
export class SaveAssignmentUseCase {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
  ) {}

  async execute(actor: Actor, input: AssignmentInput, id?: string): Promise<AssignmentDto> {
    assertRole(actor, "teacher");
    const now = this.d.clock.now();
    return this.d.uow.run(async () => {
      const previous = id ? (await this.access.forTeacher(actor, id)).assignment : null;
      const [course] = await this.d.courses.courses(actor.institutionId, { courseIds: [input.courseId] });
      if (!course || course.teacherId !== actor.userId) throw new NotFoundError("Clase no encontrada.");
      if (!(await this.d.terms.termIds(actor)).includes(input.termId)) {
        throw new InvalidAssignmentError("El periodo no existe.");
      }
      if (input.recipients.mode === "students") {
        const enrolled = new Set(await this.d.courses.enrolledStudentIds(actor.institutionId, course.id));
        if (input.recipients.studentIds.some((s) => !enrolled.has(s))) {
          throw new InvalidAssignmentError("Algún alumno elegido no está inscrito en la clase.");
        }
      }

      const assignment: Assignment = {
        id: previous?.id ?? this.d.ids.next(),
        institutionId: actor.institutionId,
        courseId: course.id,
        termId: input.termId,
        kind: input.kind,
        title: input.title.trim(),
        instructions: input.instructions,
        publication: input.publication,
        publishAt: input.publication === "scheduled" && input.publishAt ? new Date(input.publishAt) : null,
        availableFrom: new Date(input.availableFrom),
        dueAt: new Date(input.dueAt),
        closesAt: input.closesAt ? new Date(input.closesAt) : null,
        submissionModes: [...new Set(input.submissionModes)],
        maxAttempts: input.maxAttempts,
        latePolicy: input.latePolicy,
        latePenaltyPct: input.latePolicy === "penalize" ? input.latePenaltyPct : 0,
        recipients:
          input.recipients.mode === "group"
            ? { mode: "group" }
            : { mode: "students", studentIds: [...new Set(input.recipients.studentIds)] },
        evaluation: input.evaluation,
        maxPointsMilli: toMilli(input.maxPoints),
        links: input.links,
        createdBy: previous?.createdBy ?? actor.userId,
        createdAt: previous?.createdAt ?? now,
      };
      assertValidAssignment(assignment, now, previous);

      if (previous && (await this.d.activity.hasSentVersions(actor.institutionId, previous.id))) {
        if (previous.courseId !== assignment.courseId) {
          throw new AssignmentLockedError("La actividad ya tiene entregas: no se puede cambiar de clase.");
        }
        if (assignment.publication === "draft" && previous.publication !== "draft") {
          throw new AssignmentLockedError("La actividad ya tiene entregas: no puede volver a borrador.");
        }
        if (assignment.maxPointsMilli !== previous.maxPointsMilli || assignment.evaluation !== previous.evaluation) {
          throw new AssignmentLockedError(
            "La actividad ya tiene entregas: no se pueden cambiar los puntos ni la evaluación.",
          );
        }
      }

      if (previous && assignment.recipients.mode === "students") {
        const kept = new Set(assignment.recipients.studentIds);
        const sent = await this.d.activity.studentsWithVersions(actor.institutionId, previous.id);
        if (sent.some((id) => !kept.has(id))) {
          throw new AssignmentLockedError("No puedes quitar de los destinatarios a alumnos que ya entregaron.");
        }
      }

      const files = await this.d.files.assertOwnReadyFiles(actor, input.fileIds);
      if (previous) await this.d.assignments.update(assignment, input.fileIds);
      else await this.d.assignments.insert(assignment, input.fileIds);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: previous ? "assignment.updated" : "assignment.created",
        entityType: "assignment",
        entityId: assignment.id,
        details: { title: assignment.title, publication: assignment.publication, dueAt: input.dueAt },
      });
      return toAssignmentDto(assignment, course, files, now);
    });
  }
}
