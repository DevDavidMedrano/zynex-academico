import { z } from "zod";
import { AssignmentSchema, PublicationSchema, RecipientsSchema, StudentAssignmentSchema } from "./coursework";
import { PointsSchema } from "./grades";

const Instant = z.iso.datetime({ offset: true });

export const QuestionTypeSchema = z.enum(["single", "multiple", "open"]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const QuizSettingsSchema = z.object({
  /** Minutos; 0 = sin límite. */
  durationMinutes: z.number().int().min(0).max(300),
  shuffle: z.boolean(),
  grading: z.enum(["automatic", "manual"]),
  /** after_due: con la nota publicada y pasada la fecha límite; never: nunca. */
  showAnswers: z.enum(["after_due", "never"]),
  /** on_grade: la nota automática se publica sola; batch: queda en borrador para publicar en lote. */
  publish: z.enum(["on_grade", "batch"]),
});
export type QuizSettings = z.infer<typeof QuizSettingsSchema>;

export const QuestionInputSchema = z
  .object({
    /** Se conserva al editar. */
    id: z.string().max(40).optional(),
    type: QuestionTypeSchema,
    text: z.string().trim().min(1, "Escribe el enunciado.").max(4000),
    points: PointsSchema.refine((v) => v > 0, "Debe valer más de 0 puntos."),
    options: z
      .array(z.object({ id: z.string().max(40).optional(), text: z.string().trim().max(500), correct: z.boolean() }))
      .max(10)
      .default([]),
    keywords: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    guide: z.string().max(4000).default(""),
  })
  // Mismas reglas que `assertValidQuiz` del dominio, para que el creador las muestre antes de enviar (AGENTS §3.3).
  .superRefine((q, ctx) => {
    if (q.type === "open") return;
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["options"], message });
    if (q.options.length < 2) return issue("Agrega al menos 2 opciones.");
    if (q.options.some((o) => !o.text.trim())) return issue("Hay una opción vacía.");
    const correct = q.options.filter((o) => o.correct).length;
    if (q.type === "single" && correct !== 1) issue("Marca exactamente una opción correcta.");
    if (q.type === "multiple" && correct < 1) issue("Marca al menos una opción correcta.");
  });
export type QuestionInput = z.input<typeof QuestionInputSchema>;

/** Crear o editar un examen: datos de la actividad + cuestionario. Los puntos son la suma de las preguntas. */
export const ExamBodySchema = z.object({
  courseId: z.uuid(),
  termId: z.uuid(),
  kind: z.enum(["exam", "practice", "homework", "project", "participation"]).default("exam"),
  title: z.string().trim().min(1, "Escribe el título.").max(160),
  instructions: z.string().max(10_000).default(""),
  publication: PublicationSchema,
  publishAt: Instant.nullable(),
  availableFrom: Instant,
  dueAt: Instant,
  closesAt: Instant.nullable(),
  maxAttempts: z.number().int().min(0).max(10),
  latePolicy: z.enum(["allow", "block", "penalize"]),
  latePenaltyPct: z.number().int().min(0).max(100),
  recipients: RecipientsSchema,
  settings: QuizSettingsSchema,
  questions: z.array(QuestionInputSchema).min(1, "Agrega al menos una pregunta.").max(100),
});
export type ExamBody = z.input<typeof ExamBodySchema>;

/** Pregunta completa (solo docente): incluye correctas, claves y respuesta esperada. */
export const TeacherQuestionSchema = z.object({
  id: z.string(),
  type: QuestionTypeSchema,
  text: z.string(),
  points: z.number(),
  options: z.array(z.object({ id: z.string(), text: z.string(), correct: z.boolean() })),
  keywords: z.array(z.string()),
  guide: z.string(),
});
export type TeacherQuestion = z.infer<typeof TeacherQuestionSchema>;

export const TeacherExamSchema = z.object({
  assignment: AssignmentSchema,
  settings: QuizSettingsSchema,
  questions: z.array(TeacherQuestionSchema),
  /** Con intentos (en curso o enviados) las preguntas y la configuración ya no se editan. */
  locked: z.boolean(),
  attempts: z.number().int(),
});
export type TeacherExam = z.infer<typeof TeacherExamSchema>;

export const TeacherExamSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
  publication: PublicationSchema,
  visible: z.boolean(),
  availableFrom: z.iso.datetime(),
  dueAt: z.iso.datetime(),
  questions: z.number().int(),
  maxPoints: z.number(),
  counts: z.object({
    recipients: z.number().int(),
    inProgress: z.number().int(),
    submitted: z.number().int(),
    pending: z.number().int(),
  }),
});
export type TeacherExamSummary = z.infer<typeof TeacherExamSummarySchema>;

// ---------- Alumno ----------

/** Pregunta para presentar: sin correctas, claves ni guía (AGENTS §17). Opciones en el orden de este intento. */
export const StudentQuestionSchema = z.object({
  id: z.string(),
  type: QuestionTypeSchema,
  text: z.string(),
  points: z.number(),
  options: z.array(z.object({ id: z.string(), text: z.string() })),
});
export type StudentQuestion = z.infer<typeof StudentQuestionSchema>;

export const AnswerSchema = z.union([z.string().max(10_000), z.array(z.string().max(40)).max(10)]);
export const AnswersBodySchema = z.object({
  answers: z
    .record(z.string().max(40), AnswerSchema)
    .refine((r) => Object.keys(r).length <= 100, "Demasiadas respuestas."),
});

export const InProgressAttemptSchema = z.object({
  attemptId: z.string(),
  number: z.number().int(),
  startedAt: z.iso.datetime(),
  /** Fin según el servidor; null = sin límite. El reloj del navegador se ajusta con `serverNow`. */
  endsAt: z.iso.datetime().nullable(),
  serverNow: z.iso.datetime(),
  questions: z.array(StudentQuestionSchema),
  answers: z.record(z.string(), AnswerSchema),
});
export type InProgressAttempt = z.infer<typeof InProgressAttemptSchema>;

export const StudentAttemptSchema = z.object({
  number: z.number().int(),
  submittedAt: z.iso.datetime(),
  autoSubmitted: z.boolean(),
  late: z.boolean(),
  receiptNumber: z.string().nullable(),
  /** Solo con la nota publicada (en la escala de la escuela). */
  value: z.number().nullable(),
  pending: z.boolean(),
});

/** Revisión pregunta por pregunta: solo con nota publicada, pasada la fecha límite y si el docente lo permite. */
export const AnswerReviewSchema = z.object({
  questionId: z.string(),
  type: QuestionTypeSchema,
  text: z.string(),
  points: z.number(),
  options: z.array(z.object({ id: z.string(), text: z.string(), correct: z.boolean() })),
  answer: AnswerSchema.nullable(),
  earned: z.number().nullable(),
});

export const StudentExamSchema = z.object({
  assignment: StudentAssignmentSchema.shape.assignment,
  settings: QuizSettingsSchema.pick({ durationMinutes: true, showAnswers: true }),
  questions: z.number().int(),
  maxPoints: z.number(),
  attemptsUsed: z.number().int(),
  decision: z.discriminatedUnion("allowed", [
    z.object({ allowed: z.literal(true), late: z.boolean() }),
    z.object({ allowed: z.literal(false), reason: z.string(), message: z.string() }),
  ]),
  inProgress: InProgressAttemptSchema.nullable(),
  attempts: z.array(StudentAttemptSchema),
  grade: z.object({ value: z.number(), penaltyPct: z.number().int(), feedback: z.string() }).nullable(),
  review: z.array(AnswerReviewSchema).nullable(),
  /** Motivo por el que no se muestran las respuestas (si aplica). */
  reviewNote: z.string().nullable(),
});
export type StudentExam = z.infer<typeof StudentExamSchema>;

export const StudentExamSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
  availableFrom: z.iso.datetime(),
  dueAt: z.iso.datetime(),
  state: z.enum(["in_progress", "available", "upcoming", "submitted", "overdue", "exempt"]),
  attemptsUsed: z.number().int(),
  maxAttempts: z.number().int(),
  durationMinutes: z.number().int(),
  value: z.number().nullable(),
});
export type StudentExamSummary = z.infer<typeof StudentExamSummarySchema>;

export const AttemptReceiptSchema = z.object({
  receiptNumber: z.string(),
  versionNumber: z.number().int(),
  submittedAt: z.iso.datetime(),
  autoSubmitted: z.boolean(),
  late: z.boolean(),
});
export type AttemptReceipt = z.infer<typeof AttemptReceiptSchema>;

// ---------- Docente: resultados y revisión ----------

export const ExamResultRowSchema = z.object({
  student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
  status: z.enum(["not_started", "in_progress", "pending", "draft", "graded", "exempt"]),
  attempts: z.number().int(),
  bestAttemptId: z.string().nullable(),
  /** Mejor intento en la escala de la escuela (incluye borradores; el docente los ve). */
  value: z.number().nullable(),
  lastSubmittedAt: z.iso.datetime().nullable(),
});
export const ExamResultsSchema = z.object({ maxPoints: z.number(), rows: z.array(ExamResultRowSchema) });
export type ExamResults = z.infer<typeof ExamResultsSchema>;

export const AttemptReviewSchema = z.object({
  attempt: z.object({
    id: z.string(),
    number: z.number().int(),
    student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
    startedAt: z.iso.datetime(),
    submittedAt: z.iso.datetime().nullable(),
    autoSubmitted: z.boolean(),
    late: z.boolean(),
    pending: z.boolean(),
    total: z.number().nullable(),
  }),
  maxPoints: z.number(),
  questions: z.array(
    TeacherQuestionSchema.extend({
      answer: AnswerSchema.nullable(),
      /** Puntaje calculado automáticamente (sugerencia; null en abiertas sin claves o modo manual). */
      suggested: z.number().nullable(),
      /** Puntaje guardado. */
      score: z.number().nullable(),
    }),
  ),
  grade: z.object({ feedback: z.string(), privateNote: z.string(), published: z.boolean() }).nullable(),
});
export type AttemptReview = z.infer<typeof AttemptReviewSchema>;

export const ReviewAttemptBodySchema = z.object({
  scores: z
    .record(z.string().max(40), PointsSchema)
    .refine((r) => Object.keys(r).length <= 100, "Demasiadas preguntas."),
  feedback: z.string().max(5000).default(""),
  privateNote: z.string().max(5000).default(""),
  publish: z.boolean(),
});
