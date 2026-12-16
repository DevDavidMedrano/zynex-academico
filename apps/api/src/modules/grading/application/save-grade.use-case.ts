import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { fromMilli, toMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { statusAfterGrading } from "../../submissions";
import {
  assertPointsInRange,
  frozenPenalty,
  type Grade,
  type QualitativeLevel,
  qualitativePointsMilli,
} from "../domain/grade";
import { GradeNotAllowedError, InvalidGradeError } from "../domain/grading.errors";
import { scoreRubric } from "../domain/rubric";
import { type GradingDeps, notifyPublished } from "./grading.deps";
import { toGradeDto } from "./to-grade-dto";

export interface GradeInput {
  assignmentId: string;
  studentId: string;
  points?: number;
  qualitativeLevel?: QualitativeLevel;
  rubricScores?: Record<string, number>;
  feedback: string;
  privateNote: string;
  publish: boolean;
}

/**
 * Califica a un alumno destinatario: con entrega (la última versión) o como registro manual (presencial o cero explícito).
 * La penalización por tardía se congela ahora. Guardar sin publicar deja la nota en borrador (también despublica).
 */
export class SaveGradeUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(actor: Actor, input: GradeInput) {
    assertRole(actor, "teacher");
    const { gradeScale } = await this.d.settings.get(actor);
    return this.d.uow.run(async () => {
      const { assignment } = await this.d.assignments.forTeacher(actor, input.assignmentId);
      const recipients = await this.d.assignments.recipientIds(actor.institutionId, assignment.id);
      if (!recipients.includes(input.studentId))
        throw new NotFoundError("El alumno no es destinatario de la actividad.");
      const [submission] = await this.d.submissions.list(actor.institutionId, {
        assignmentIds: [assignment.id],
        studentId: input.studentId,
      });
      if (submission?.status === "exempt") throw new GradeNotAllowedError("El alumno está exento de esta actividad.");
      if (assignment.evaluation === "quiz") {
        throw new GradeNotAllowedError("Los exámenes en línea se califican desde la revisión del examen.");
      }

      const max = assignment.maxPointsMilli;
      let pointsMilli: number;
      let rubricScores: Grade["rubricScores"] = null;
      let qualitativeLevel: QualitativeLevel | null = null;
      if (assignment.evaluation === "rubric") {
        if (!input.rubricScores) throw new InvalidGradeError("Califica cada criterio de la rúbrica.");
        const raw = Object.fromEntries(Object.entries(input.rubricScores).map(([k, v]) => [k, toMilli(v)]));
        const scored = scoreRubric(assignment.rubric ?? [], raw);
        rubricScores = scored.scores;
        pointsMilli = scored.totalMilli;
      } else if (assignment.evaluation === "qualitative") {
        if (!input.qualitativeLevel) throw new InvalidGradeError("Elige un nivel.");
        qualitativeLevel = input.qualitativeLevel;
        pointsMilli = qualitativePointsMilli(qualitativeLevel, max);
      } else {
        if (input.points === undefined) throw new InvalidGradeError("Escribe los puntos obtenidos.");
        pointsMilli = toMilli(input.points);
      }
      assertPointsInRange(pointsMilli, max);

      const last = submission?.versions.at(-1) ?? null;
      const penalty = frozenPenalty(assignment.latePolicy, assignment.latePenaltyPct, last?.late ?? false);
      const previous = await this.d.grades.findOne(actor.institutionId, assignment.id, input.studentId);
      const now = this.d.clock.now();
      const grade: Grade = {
        id: previous?.id ?? this.d.ids.next(),
        institutionId: actor.institutionId,
        assignmentId: assignment.id,
        studentId: input.studentId,
        pointsMilli,
        rubricScores,
        qualitativeLevel,
        feedback: input.feedback.trim(),
        privateNote: input.privateNote.trim(),
        published: input.publish,
        gradedVersion: last?.number ?? null,
        ...penalty,
        needsReview: false,
        pending: false,
        gradedBy: actor.userId,
        gradedAt: now,
      };
      grade.id = await this.d.grades.save(grade);
      if (input.publish && !previous?.published) {
        await notifyPublished(this.d, actor.institutionId, [input.studentId], assignment.title);
      }
      // Con corrección pendiente la entrega sigue «en corrección» hasta que el alumno envíe la nueva versión.
      const nextStatus = statusAfterGrading(submission ?? null, input.publish);
      if (submission && nextStatus) await this.d.submissions.setStatus(actor.institutionId, submission.id, nextStatus);
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: input.publish ? "grade.published" : previous?.published ? "grade.unpublished" : "grade.saved_draft",
        entityType: "grade",
        entityId: grade.id,
        details: {
          assignmentId: assignment.id,
          studentId: input.studentId,
          before: previous ? { points: fromMilli(previous.pointsMilli), published: previous.published } : null,
          after: { points: fromMilli(pointsMilli), published: input.publish, penaltyPct: grade.penaltyPct },
          manual: last === null,
        },
      });
      return toGradeDto(grade, max, gradeScale);
    });
  }
}
