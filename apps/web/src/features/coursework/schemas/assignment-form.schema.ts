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
  evaluation: z.enum(["numeric", "qualitative"]),
  maxPoints: z.number({ error: "Escribe los puntos máximos." }),
  links: z.array(z.object({ title: z.string(), url: z.string() })),
  files: z.array(FileInfoSchema),
});
export type AssignmentFormValues = z.infer<typeof FormShape>;
export type AssignmentFormOutput = z.output<typeof AssignmentBodySchema>;

const issue = (ctx: z.RefinementCtx, path: string, message: string) =>
  ctx.addIssue({ code: "custom", path: [path], message });

/**
 * Esquema del formulario para una zona horaria. Repite en el navegador las comprobaciones de fechas que el servidor
 * vuelve a hacer (la fecha límite futura solo se exige al crear o si cambió al editar).
 */
export function makeAssignmentFormSchema(timeZone: string, originalDueAt: string | null) {
  const iso = (v: string) => (v ? localInputToIso(v, timeZone) : null);
  return FormShape.superRefine((v, ctx) => {
    const due = iso(v.dueAt);
    if (!due) return issue(ctx, "dueAt", "La fecha límite es obligatoria.");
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
  })
    .transform((v) => ({
      courseId: v.courseId,
      termId: v.termId,
      kind: v.kind,
      title: v.title,
      instructions: v.instructions,
      publication: v.publication,
      publishAt: v.publication === "scheduled" ? iso(v.publishAt) : null,
      availableFrom: iso(v.availableFrom) ?? "",
      dueAt: iso(v.dueAt) ?? "",
      closesAt: iso(v.closesAt),
      submissionModes: v.submissionModes,
      maxAttempts: v.maxAttempts,
      latePolicy: v.latePolicy,
      latePenaltyPct: v.latePolicy === "penalize" ? v.latePenaltyPct : 0,
      recipients:
        v.recipientsMode === "group"
          ? { mode: "group" as const }
          : { mode: "students" as const, studentIds: v.studentIds },
      evaluation: v.evaluation,
      maxPoints: v.maxPoints,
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
      // Rúbrica y examen en línea llegan en fases siguientes; aquí se editan como numéricas.
      evaluation: existing.evaluation === "qualitative" ? "qualitative" : "numeric",
      maxPoints: existing.maxPoints,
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
    links: [],
    files: [],
  };
}
