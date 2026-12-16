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
import type { AssignmentNotices } from "./assignment-notices";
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
  evaluation: "numeric" | "qualitative" | "rubric" | "quiz";
  maxPoints: number;
  rubric: { id?: string; name: string; description: string; max: number }[] | null;
  links: { title: string; url: string }[];
  fileIds: string[];
}

/** Cambió la estructura de la rúbrica (ids o máximos); renombrar un criterio no recalcula (beta app.js:1905). */
function rubricChanged(a: Assignment, b: Assignment): boolean {
  const sig = (x: Assignment) => (x.rubric ?? []).map((c) => `${c.id}:${c.maxMilli}`).join("|");
  return sig(a) !== sig(b);
}

/**
 * Crea (sin `id`) o edita una actividad de una clase del docente.
 * - Con versiones enviadas: no se cambia de clase, no vuelve a borrador y no se quita a quien ya entregó.
 * - Con calificaciones: no se cambia el tipo de evaluación ni los puntos (salvo la rúbrica, que recalcula las notas).
 */
export class SaveAssignmentUseCase {
  constructor(
    private readonly d: AssignmentsDeps,
    private readonly access: AssignmentAccess,
    private readonly notices: AssignmentNotices,
  ) {}

  /** Con rúbrica, el máximo es la suma de los criterios; los criterios conservan su id para no perder notas. */
  private pointsAndRubric(input: AssignmentInput, previous: Assignment | null) {
    if (input.evaluation !== "rubric") return { maxPointsMilli: toMilli(input.maxPoints), rubric: null };
    const known = new Set((previous?.rubric ?? []).map((c) => c.id));
    const rubric = (input.rubric ?? []).map((c) => ({
      id: c.id && known.has(c.id) ? c.id : this.d.ids.next(),
      name: c.name.trim(),
      description: c.description.trim(),
      maxMilli: toMilli(c.max),
    }));
    return { maxPointsMilli: rubric.reduce((s, c) => s + c.maxMilli, 0), rubric };
  }

  /**
   * `fromExams`: solo el módulo de exámenes crea o edita actividades de tipo examen en línea (sus puntos son la suma de
   * las preguntas y se guardan junto con el cuestionario en la misma transacción).
   */
  async execute(
    actor: Actor,
    input: AssignmentInput,
    id?: string,
    { fromExams = false }: { fromExams?: boolean } = {},
  ): Promise<AssignmentDto> {
    assertRole(actor, "teacher");
    const now = this.d.clock.now();
    return this.d.uow.run(async () => {
      const previous = id ? (await this.access.forTeacher(actor, id)).assignment : null;
      if (!fromExams && (input.evaluation === "quiz" || previous?.evaluation === "quiz")) {
        throw new AssignmentLockedError("Este es un examen en línea: créalo o edítalo desde «Exámenes».");
      }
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
        ...this.pointsAndRubric(input, previous),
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
      }
      const graded = previous ? await this.d.grades.hasGrades(actor.institutionId, previous.id) : false;
      if (previous && graded) {
        if (assignment.evaluation !== previous.evaluation) {
          throw new AssignmentLockedError(
            "La actividad ya tiene calificaciones: no se puede cambiar el tipo de evaluación.",
          );
        }
        if (assignment.evaluation !== "rubric" && assignment.maxPointsMilli !== previous.maxPointsMilli) {
          throw new AssignmentLockedError(
            "La actividad ya tiene calificaciones: no se pueden cambiar los puntos máximos.",
          );
        }
      }
      if (previous && assignment.recipients.mode === "students") {
        const kept = new Set(assignment.recipients.studentIds);
        const sent = await this.d.activity.studentsWithVersions(actor.institutionId, previous.id);
        if (sent.some((sid) => !kept.has(sid))) {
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
        details: {
          title: assignment.title,
          publication: assignment.publication,
          dueAt: input.dueAt,
          maxPoints: input.evaluation === "rubric" ? assignment.maxPointsMilli / 1000 : input.maxPoints,
          evaluation: assignment.evaluation,
        },
      });
      if (previous && graded && assignment.evaluation === "rubric" && rubricChanged(previous, assignment)) {
        await this.d.grades.rubricChanged(actor, assignment.id, assignment.rubric ?? []);
      }
      await this.notices.announceIfVisible(assignment, now);
      return toAssignmentDto(assignment, course, files, now);
    });
  }
}
