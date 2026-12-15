import {
  AssignmentKindSchema,
  ExamBodySchema,
  LatePolicySchema,
  PublicationSchema,
  QuestionTypeSchema,
  QuizSettingsSchema,
  type TeacherExam,
} from "@zynex/contracts";
import { z } from "zod";
import { endOfDayInDays, isoToLocalInput, nowLocalInput } from "@/features/coursework/lib/datetime";
import { refineSchedule, scheduleBody } from "@/features/coursework/schemas/assignment-form.schema";

/**
 * Valores del creador de exámenes. `questionId`/`optionId` conservan los ids al editar (vacío = nuevo); se llaman así
 * para no chocar con el `id` interno de `useFieldArray`. Al enviar se validan con `ExamBodySchema` (el del servidor).
 */
const OptionShape = z.object({ optionId: z.string(), text: z.string(), correct: z.boolean() });
const QuestionShape = z.object({
  questionId: z.string(),
  type: QuestionTypeSchema,
  text: z.string(),
  /** NaN = campo vacío. */
  points: z.union([z.number(), z.nan()]),
  options: z.array(OptionShape),
  keywords: z.array(z.string()),
  guide: z.string(),
});

const FormShape = z.object({
  courseId: z.string().min(1, "Elige la clase."),
  termId: z.string().min(1, "Elige el periodo."),
  kind: AssignmentKindSchema,
  title: z.string(),
  instructions: z.string(),
  publication: PublicationSchema,
  publishAt: z.string(),
  availableFrom: z.string(),
  dueAt: z.string(),
  closesAt: z.string(),
  maxAttempts: z.number(),
  latePolicy: LatePolicySchema,
  latePenaltyPct: z.number({ error: "Escribe un porcentaje." }),
  recipientsMode: z.enum(["group", "students"]),
  studentIds: z.array(z.string()),
  durationMinutes: z.union([z.number(), z.nan()]),
  shuffle: z.boolean(),
  grading: QuizSettingsSchema.shape.grading,
  showAnswers: QuizSettingsSchema.shape.showAnswers,
  publish: QuizSettingsSchema.shape.publish,
  questions: z.array(QuestionShape),
});
export type ExamFormValues = z.infer<typeof FormShape>;
export type ExamFormQuestion = ExamFormValues["questions"][number];
export type ExamFormOutput = z.output<typeof ExamBodySchema>;

/** Suma de puntos en milésimas (sin errores de coma flotante); los campos vacíos no suman. */
export function questionsTotal(questions: { points: number }[]): number {
  const milli = questions.reduce((s, q) => s + (Number.isFinite(q.points) ? Math.round(q.points * 1000) : 0), 0);
  return milli / 1000;
}

const option = (text = "", correct = false) => ({ optionId: "", text, correct });

/** Pregunta nueva según el botón del creador (beta app.js:2005-2010). Verdadero/Falso es opción única. */
export function newQuestion(kind: "single" | "multiple" | "true_false" | "open"): ExamFormQuestion {
  const base = { questionId: "", text: "", keywords: [], guide: "" };
  if (kind === "open") return { ...base, type: "open", points: 2, options: [] };
  if (kind === "true_false") {
    return { ...base, type: "single", points: 1, options: [option("Verdadero"), option("Falso")] };
  }
  return { ...base, type: kind, points: 1, options: [option(), option(), option()] };
}

/** Copia sin ids (se guardará como pregunta nueva). */
export function duplicateQuestion(q: ExamFormQuestion): ExamFormQuestion {
  return {
    ...q,
    questionId: "",
    options: q.options.map((o) => ({ ...o, optionId: "" })),
    keywords: [...q.keywords],
  };
}

/** Las rutas de error del contrato (`settings.durationMinutes`) se muestran en el campo del formulario. */
const formPath = (path: PropertyKey[]) => (path[0] === "settings" ? path.slice(1) : path).map(String);

export function makeExamFormSchema(timeZone: string, originalDueAt: string | null) {
  return FormShape.superRefine((v, ctx) => {
    refineSchedule(v, ctx, timeZone, originalDueAt);
    if (Number.isNaN(v.durationMinutes)) {
      ctx.addIssue({ code: "custom", path: ["durationMinutes"], message: "Escribe la duración (0 = sin límite)." });
    }
    v.questions.forEach((q, i) => {
      if (Number.isNaN(q.points)) {
        ctx.addIssue({ code: "custom", path: ["questions", i, "points"], message: "Escribe los puntos." });
      }
    });
  })
    .transform((v) => ({
      courseId: v.courseId,
      termId: v.termId,
      kind: v.kind,
      title: v.title,
      instructions: v.instructions,
      ...scheduleBody(v, timeZone),
      maxAttempts: v.maxAttempts,
      settings: {
        durationMinutes: v.durationMinutes,
        shuffle: v.shuffle,
        grading: v.grading,
        showAnswers: v.showAnswers,
        publish: v.publish,
      },
      questions: v.questions.map((q) => ({
        ...(q.questionId ? { id: q.questionId } : {}),
        type: q.type,
        text: q.text,
        points: q.points,
        options:
          q.type === "open"
            ? []
            : q.options.map((o) => ({ ...(o.optionId ? { id: o.optionId } : {}), text: o.text, correct: o.correct })),
        keywords: q.type === "open" ? q.keywords : [],
        guide: q.type === "open" ? q.guide : "",
      })),
    }))
    .transform((body, ctx): ExamFormOutput => {
      const parsed = ExamBodySchema.safeParse(body);
      if (parsed.success) return parsed.data;
      for (const i of parsed.error.issues) ctx.addIssue({ code: "custom", path: formPath(i.path), message: i.message });
      return z.NEVER;
    });
}

/** Valores iniciales: copia del examen al editar, o los de la beta al crear (límite: hoy + 7 días, 23:59). */
export function initialExamValues(
  timeZone: string,
  defaults: { courseId: string; termId: string },
  existing?: TeacherExam,
): ExamFormValues {
  if (existing) {
    const a = existing.assignment;
    const local = (v: string | null) => (v ? isoToLocalInput(v, timeZone) : "");
    return {
      courseId: a.course.id,
      termId: a.termId,
      kind: a.kind,
      title: a.title,
      instructions: a.instructions,
      publication: a.publication,
      publishAt: local(a.publishAt),
      availableFrom: local(a.availableFrom),
      dueAt: local(a.dueAt),
      closesAt: local(a.closesAt),
      maxAttempts: a.maxAttempts,
      latePolicy: a.latePolicy,
      latePenaltyPct: a.latePenaltyPct || 10,
      recipientsMode: a.recipients.mode,
      studentIds: a.recipients.mode === "students" ? a.recipients.studentIds : [],
      ...existing.settings,
      questions: existing.questions.map((q) => ({
        questionId: q.id,
        type: q.type,
        text: q.text,
        points: q.points,
        options: q.options.map((o) => ({ optionId: o.id, text: o.text, correct: o.correct })),
        keywords: q.keywords,
        guide: q.guide,
      })),
    };
  }
  return {
    courseId: defaults.courseId,
    termId: defaults.termId,
    kind: "exam",
    title: "",
    instructions: "",
    publication: "published",
    publishAt: "",
    availableFrom: nowLocalInput(timeZone),
    dueAt: endOfDayInDays(7, timeZone),
    closesAt: "",
    maxAttempts: 1,
    latePolicy: "block",
    latePenaltyPct: 10,
    recipientsMode: "group",
    studentIds: [],
    durationMinutes: 30,
    shuffle: false,
    grading: "automatic",
    showAnswers: "after_due",
    publish: "on_grade",
    questions: [newQuestion("single")],
  };
}
