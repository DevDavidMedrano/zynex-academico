import { type Actor, assertRole } from "../../../shared/kernel/actor";
import { toMilli } from "../../../shared/kernel/decimal";
import { NotFoundError } from "../../../shared/kernel/domain-error";
import { QuizLockedError } from "../domain/exams.errors";
import { assertValidQuiz, type Question, type QuizSettings, quizContentChanged, quizMaxMilli } from "../domain/quiz";
import type { ExamsDeps } from "./exams.deps";
import { toTeacherQuestion } from "./to-exam-dto";

export interface ExamInput {
  courseId: string;
  termId: string;
  kind: "exam" | "practice" | "homework" | "project" | "participation";
  title: string;
  instructions: string;
  publication: "draft" | "scheduled" | "published";
  publishAt: string | null;
  availableFrom: string;
  dueAt: string;
  closesAt: string | null;
  maxAttempts: number;
  latePolicy: "allow" | "block" | "penalize";
  latePenaltyPct: number;
  recipients: { mode: "group" } | { mode: "students"; studentIds: string[] };
  settings: QuizSettings;
  questions: {
    id?: string;
    type: Question["type"];
    text: string;
    points: number;
    options: { id?: string; text: string; correct: boolean }[];
    keywords: string[];
    guide: string;
  }[];
}

/**
 * Crea (sin `id`) o edita un examen: la actividad (puntos = suma de preguntas) y el cuestionario, en una transacción.
 * Con intentos (en curso o enviados) las preguntas y la configuración quedan bloqueadas; las fechas sí se pueden ajustar.
 */
export class SaveExamUseCase {
  constructor(private readonly d: ExamsDeps) {}

  private async lockState(institutionId: string, assignmentId: string) {
    const attempts = await this.d.attempts.countForAssignment(institutionId, assignmentId);
    return { locked: attempts > 0, attempts };
  }

  async execute(actor: Actor, input: ExamInput, id?: string) {
    assertRole(actor, "teacher");
    return this.d.uow.run(async () => {
      if (id) {
        const { assignment } = await this.d.assignments.forTeacher(actor, id);
        // Solo exámenes: con `fromExams` se podría convertir en examen una actividad normal con entregas o notas.
        if (assignment.evaluation !== "quiz") throw new NotFoundError("Examen no encontrado.");
      }
      const previous = id ? await this.d.quizzes.find(actor.institutionId, id) : null;
      const known = new Set((previous?.questions ?? []).map((q) => q.id));
      const questions: Question[] = input.questions.map((q) => {
        const qid = q.id && known.has(q.id) ? q.id : this.d.ids.next();
        const prevOptions = new Set(previous?.questions.find((p) => p.id === qid)?.options.map((o) => o.id) ?? []);
        return {
          id: qid,
          type: q.type,
          text: q.text.trim(),
          pointsMilli: toMilli(q.points),
          options:
            q.type === "open"
              ? []
              : q.options.map((o) => ({
                  id: o.id && prevOptions.has(o.id) ? o.id : this.d.ids.next(),
                  text: o.text.trim(),
                  correct: o.correct,
                })),
          keywords: q.type === "open" ? q.keywords.map((k) => k.trim()).filter(Boolean) : [],
          guide: q.type === "open" ? q.guide.trim() : "",
        };
      });
      assertValidQuiz(questions, input.settings);

      if (id && previous && (await this.d.attempts.countForAssignment(actor.institutionId, id)) > 0) {
        if (quizContentChanged(previous, { questions, settings: input.settings })) {
          throw new QuizLockedError(
            "El examen ya tiene intentos: las preguntas y la configuración no se pueden cambiar. Duplícalo para crear otra versión.",
          );
        }
      }

      const maxMilli = quizMaxMilli(questions);
      const assignment = await this.d.assignments.saveQuiz(
        actor,
        {
          courseId: input.courseId,
          termId: input.termId,
          kind: input.kind,
          title: input.title,
          instructions: input.instructions,
          publication: input.publication,
          publishAt: input.publishAt,
          availableFrom: input.availableFrom,
          dueAt: input.dueAt,
          closesAt: input.closesAt,
          submissionModes: ["quiz"],
          maxAttempts: input.maxAttempts,
          latePolicy: input.latePolicy,
          latePenaltyPct: input.latePenaltyPct,
          recipients: input.recipients,
          evaluation: "quiz",
          maxPoints: maxMilli / 1000,
          rubric: null,
          links: [],
          fileIds: [],
        },
        id,
      );
      await this.d.quizzes.save({
        assignmentId: assignment.id,
        institutionId: actor.institutionId,
        settings: input.settings,
        questions,
      });
      await this.d.audit.record({
        institutionId: actor.institutionId,
        actorId: actor.userId,
        action: id ? "exam.updated" : "exam.created",
        entityType: "assignment",
        entityId: assignment.id,
        details: { questions: questions.length, maxPoints: maxMilli / 1000, settings: input.settings },
      });
      return {
        assignment,
        settings: input.settings,
        questions: questions.map(toTeacherQuestion),
        ...(await this.lockState(actor.institutionId, assignment.id)),
      };
    });
  }
}
