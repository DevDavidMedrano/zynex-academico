import {
  type Assignment,
  AssignmentBodySchema,
  AssignmentKindSchema,
  FileInfoSchema,
  LatePolicySchema,
  PublicationSchema,
  SubmissionModeSchema,
} from "@zynex/contracts";
import { z } from "zod";
import { endOfDayInDays, isoToLocalInput, localInputToIso, nowLocalInput } from "../lib/datetime";

/**
 * Valores del creador de actividades. Las fechas son cadenas de `datetime-local` en la zona de la institución;
 * al enviar se convierten a ISO y se validan con `AssignmentBodySchema` (el mismo esquema que usa el servidor).
 */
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
  submissionModes: z.array(SubmissionModeSchema),
  maxAttempts: z.number(),
  latePolicy: LatePolicySchema,
  latePenaltyPct: z.number({ error: "Escribe un porcentaje." }),
  recipientsMode: z.enum(["group", "students"]),
  studentIds: z.array(z.string()),
  evaluation: z.enum(["numeric", "qualitative", "rubric"]),
  maxPoints: z.number({ error: "Escribe los puntos máximos." }),
  /** `criterionId` conserva el id del criterio al editar (las notas están ligadas a él); vacío = criterio nuevo. */
  rubric: z.array(
    z.object({
      criterionId: z.string(),
      name: z.string(),
      description: z.string(),
      /** NaN = campo vacío; solo se exige si la evaluación es con rúbrica. */
      max: z.union([z.number(), z.nan()]),
    }),
  ),
  links: z.array(z.object({ title: z.string(), url: z.string() })),
  files: z.array(FileInfoSchema),
});
export type AssignmentFormValues = z.infer<typeof FormShape>;
export type AssignmentFormOutput = z.output<typeof AssignmentBodySchema>;

/** Puntaje máximo de una rúbrica (suma de criterios, en milésimas para no acumular errores de coma flotante). */
export function rubricTotal(rubric: { max: number }[]): number {
  const milli = rubric.reduce((s, c) => s + (Number.isFinite(c.max) ? Math.round(c.max * 1000) : 0), 0);
  return milli / 1000;
}

const issue = (ctx: z.RefinementCtx, path: string, message: string) =>
  ctx.addIssue({ code: "custom", path: [path], message });

/** Campos de programación y destinatarios que comparten el creador de actividades y el de exámenes. */
export interface ScheduleFields {
  publication: "draft" | "scheduled" | "published";
  publishAt: string;
  availableFrom: string;
  dueAt: string;
  closesAt: string;
  latePolicy: "allow" | "block" | "penalize";
  latePenaltyPct: number;
  recipientsMode: "group" | "students";
  studentIds: string[];
}

/**
 * Repite en el navegador las comprobaciones de fechas que el servidor vuelve a hacer (la fecha límite futura solo se
 * exige al crear o si cambió al editar).
 */
export function refineSchedule(
  v: ScheduleFields,
  ctx: z.RefinementCtx,
  timeZone: string,
  originalDueAt: string | null,
): void {
  const iso = (value: string) => (value ? localInputToIso(value, timeZone) : null);
  const due = iso(v.dueAt);
  if (!due) {
    issue(ctx, "dueAt", "La fecha límite es obligatoria.");
    return;
  }
  const dueMs = Date.parse(due);
  const dueChanged = !originalDueAt || Date.parse(originalDueAt) !== dueMs;
  if (dueChanged && dueMs <= Date.now()) issue(ctx, "dueAt", "La fecha límite ya pasó. Elige una fecha futura.");
  const from = iso(v.availableFrom);
  if (!from) issue(ctx, "availableFrom", "Indica desde cuándo está disponible.");
  else if (Date.parse(from) > dueMs) issue(ctx, "availableFrom", "Debe ser anterior a la fecha límite.");
  const closes = iso(v.closesAt);
  if (closes && Date.parse(closes) < dueMs) issue(ctx, "closesAt", "No puede ser anterior a la fecha límite.");
  if (v.publication === "scheduled") {
    const publishAt = iso(v.publishAt);
    if (!publishAt) issue(ctx, "publishAt", "Indica cuándo se publicará.");
    else if (Date.parse(publishAt) <= Date.now()) issue(ctx, "publishAt", "Debe ser una fecha futura.");
  }
  if (v.recipientsMode === "students" && v.studentIds.length === 0) {
    issue(ctx, "studentIds", "Elige al menos un alumno.");
  }
  if (v.latePolicy === "penalize" && !(v.latePenaltyPct >= 1 && v.latePenaltyPct <= 100)) {
    issue(ctx, "latePenaltyPct", "La penalización debe estar entre 1 y 100 %.");
  }
}

/** Fechas y destinatarios del formulario → campos del cuerpo de la petición (ISO con desplazamiento). */
export function scheduleBody(v: ScheduleFields, timeZone: string) {
  const iso = (value: string) => (value ? localInputToIso(value, timeZone) : null);
  return {
    publication: v.publication,
    publishAt: v.publication === "scheduled" ? iso(v.publishAt) : null,
    availableFrom: iso(v.availableFrom) ?? "",
    dueAt: iso(v.dueAt) ?? "",
    closesAt: iso(v.closesAt),
    latePolicy: v.latePolicy,
    latePenaltyPct: v.latePolicy === "penalize" ? v.latePenaltyPct : 0,
    recipients:
      v.recipientsMode === "group"
        ? { mode: "group" as const }
        : { mode: "students" as const, studentIds: v.studentIds },
  };
}

/** Esquema del formulario de actividades para una zona horaria. */
export function makeAssignmentFormSchema(timeZone: string, originalDueAt: string | null) {
  return FormShape.superRefine((v, ctx) => {
    refineSchedule(v, ctx, timeZone, originalDueAt);
    if (v.evaluation === "rubric") {
      if (v.rubric.length === 0) issue(ctx, "rubric", "Agrega al menos un criterio.");
      v.rubric.forEach((c, i) => {
        if (Number.isNaN(c.max))
          ctx.addIssue({ code: "custom", path: ["rubric", i, "max"], message: "Escribe el máximo." });
      });
    }
  })
    .transform((v) => ({
      courseId: v.courseId,
      termId: v.termId,
      kind: v.kind,
      title: v.title,
      instructions: v.instructions,
      ...scheduleBody(v, timeZone),
      submissionModes: v.submissionModes,
      maxAttempts: v.maxAttempts,
      evaluation: v.evaluation,
      rubric:
        v.evaluation === "rubric"
          ? v.rubric.map((c) => ({
              ...(c.criterionId ? { id: c.criterionId } : {}),
              name: c.name,
              description: c.description,
              max: c.max,
            }))
          : null,
      // Con rúbrica el servidor calcula el máximo (suma de criterios); se envía la misma suma para validar aquí.
      maxPoints: v.evaluation === "rubric" ? rubricTotal(v.rubric) : v.maxPoints,
      links: v.links.map((l) => ({ title: l.title.trim(), url: l.url.trim() })),
      fileIds: v.files.map((f) => f.id),
    }))
    .transform((body, ctx): AssignmentFormOutput => {
      // Mismo esquema que valida el servidor; sus errores se muestran en el campo correspondiente.
      const parsed = AssignmentBodySchema.safeParse(body);
      if (parsed.success) return parsed.data;
      for (const i of parsed.error.issues) {
        ctx.addIssue({ code: "custom", path: i.path.map(String), message: i.message });
      }
      return z.NEVER;
    });
}

/** Rúbrica inicial de la beta (app.js:1789); se usa solo si el docente elige «Rúbrica». */
export const DEFAULT_RUBRIC = () => [
  { criterionId: "", name: "Contenido", description: "", max: 40 },
  { criterionId: "", name: "Presentación", description: "", max: 30 },
  { criterionId: "", name: "Cumplimiento de instrucciones", description: "", max: 30 },
];

/** Valores iniciales: copia de la actividad al editar, o los de la beta al crear (límite: hoy + 7 días, 23:59). */
export function initialAssignmentValues(
  timeZone: string,
  defaults: { courseId: string; termId: string; maxPoints: number },
  existing?: Assignment,
): AssignmentFormValues {
  if (existing) {
    const local = (v: string | null) => (v ? isoToLocalInput(v, timeZone) : "");
    return {
      courseId: existing.course.id,
      termId: existing.termId,
      kind: existing.kind,
      title: existing.title,
      instructions: existing.instructions,
      publication: existing.publication,
      publishAt: local(existing.publishAt),
      availableFrom: local(existing.availableFrom),
      dueAt: local(existing.dueAt),
      closesAt: local(existing.closesAt),
      submissionModes: existing.submissionModes,
      maxAttempts: existing.maxAttempts,
      latePolicy: existing.latePolicy,
      latePenaltyPct: existing.latePenaltyPct || 10,
      recipientsMode: existing.recipients.mode,
      studentIds: existing.recipients.mode === "students" ? existing.recipients.studentIds : [],
      // El examen en línea llega en la Fase 4; mientras tanto se edita como numérica.
      evaluation: existing.evaluation === "quiz" ? "numeric" : existing.evaluation,
      maxPoints: existing.maxPoints,
      rubric: existing.rubric?.length
        ? existing.rubric.map((c) => ({ criterionId: c.id, name: c.name, description: c.description, max: c.max }))
        : DEFAULT_RUBRIC(),
      links: existing.links,
      files: existing.files,
    };
  }
  return {
    courseId: defaults.courseId,
    termId: defaults.termId,
    kind: "homework",
    title: "",
    instructions: "",
    publication: "published",
    publishAt: "",
    availableFrom: nowLocalInput(timeZone),
    dueAt: endOfDayInDays(7, timeZone),
    closesAt: "",
    submissionModes: ["files"],
    maxAttempts: 2,
    latePolicy: "allow",
    latePenaltyPct: 10,
    recipientsMode: "group",
    studentIds: [],
    evaluation: "numeric",
    maxPoints: defaults.maxPoints,
    rubric: DEFAULT_RUBRIC(),
    links: [],
    files: [],
  };
}
