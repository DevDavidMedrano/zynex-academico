import type { Actor } from "../../../shared/kernel/actor";
import { fromMilli } from "../../../shared/kernel/decimal";
import { frozenPenalty, type Grade } from "../domain/grade";
import { type GradingDeps, notifyPublished } from "./grading.deps";

export interface QuizGradeInput {
  assignmentId: string;
  studentId: string;
  pointsMilli: number;
  gradedVersion: number;
  late: boolean;
  latePolicy: "allow" | "block" | "penalize";
  latePenaltyPct: number;
  pending: boolean;
  publish: boolean;
  /** Título del examen (para el aviso al alumno). */
  title: string;
  /** Si no se envían, se conservan los de la nota anterior. */
  feedback?: string;
  privateNote?: string;
}

/**
 * Nota de un examen en línea (la invoca el módulo de exámenes, que ya autorizó al docente o al alumno, o el trabajo
 * programado). Cuenta el mejor intento; con preguntas por revisar la nota queda pendiente y en borrador.
 */
export class SaveQuizGradeUseCase {
  constructor(private readonly d: GradingDeps) {}

  async execute(institutionId: string, actor: Pick<Actor, "userId">, input: QuizGradeInput, at: Date): Promise<void> {
    const previous = await this.d.grades.findOne(institutionId, input.assignmentId, input.studentId);
    const published = input.publish && !input.pending;
    const grade: Grade = {
      id: previous?.id ?? this.d.ids.next(),
      institutionId,
      assignmentId: input.assignmentId,
      studentId: input.studentId,
      pointsMilli: input.pointsMilli,
      rubricScores: null,
      qualitativeLevel: null,
      feedback: input.feedback ?? previous?.feedback ?? "",
      privateNote: input.privateNote ?? previous?.privateNote ?? "",
      published,
      gradedVersion: input.gradedVersion,
      ...frozenPenalty(input.latePolicy, input.latePenaltyPct, input.late),
      needsReview: false,
      pending: input.pending,
      gradedBy: actor.userId,
      gradedAt: at,
    };
    grade.id = await this.d.grades.save(grade);
    if (published && !previous?.published) await notifyPublished(this.d, institutionId, [input.studentId], input.title);
    // En exámenes la entrega no cambia de estado al calificar: se pueden presentar más intentos (cuenta el mejor).
    await this.d.audit.record({
      institutionId,
      actorId: actor.userId,
      action: published ? "grade.quiz_published" : "grade.quiz_saved",
      entityType: "grade",
      entityId: grade.id,
      details: {
        assignmentId: input.assignmentId,
        studentId: input.studentId,
        before: previous ? { points: fromMilli(previous.pointsMilli), published: previous.published } : null,
        after: { points: fromMilli(input.pointsMilli), published, pending: input.pending },
      },
    });
  }
}
