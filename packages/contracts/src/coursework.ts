import { z } from "zod";
import { RubricCriterionInputSchema, RubricCriterionSchema } from "./grades";

// ---------- Archivos (subida directa al almacenamiento con URL firmada; el servidor la verifica después) ----------

export const UploadRequestBodySchema = z.object({
  name: z.string().trim().min(1).max(200),
  sizeBytes: z.number().int().positive(),
  /** Informativo: el servidor decide el tipo real por la extensión verificada. */
  contentType: z.string().trim().max(120).optional(),
});
export const UploadTicketSchema = z.object({
  fileId: z.string(),
  uploadUrl: z.string(),
  /** Cabeceras que el navegador debe enviar en el PUT (están firmadas). */
  headers: z.record(z.string(), z.string()),
  expiresAt: z.iso.datetime(),
});
export type UploadTicket = z.infer<typeof UploadTicketSchema>;
export const FileInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  sizeBytes: z.number().int(),
  contentType: z.string(),
});
export type FileInfo = z.infer<typeof FileInfoSchema>;
export const DownloadUrlSchema = z.object({ url: z.string(), expiresAt: z.iso.datetime() });

// ---------- Actividades ----------

export const AssignmentKindSchema = z.enum(["homework", "practice", "project", "exam", "participation"]);
export type AssignmentKind = z.infer<typeof AssignmentKindSchema>;
export const PublicationSchema = z.enum(["draft", "scheduled", "published"]);
export const LatePolicySchema = z.enum(["allow", "block", "penalize"]);
export const SubmissionModeSchema = z.enum(["files", "text", "links", "in_person", "quiz"]);
export const EvaluationSchema = z.enum(["numeric", "qualitative", "rubric", "quiz"]);
const Instant = z.iso.datetime({ offset: true });
const HttpsUrl = z.url({ protocol: /^https?$/ }).max(500);

export const RecipientsSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("group") }),
  z.object({
    mode: z.literal("students"),
    studentIds: z.array(z.string()).min(1, "Elige al menos un alumno.").max(200),
  }),
]);

export const AssignmentBodySchema = z.object({
  courseId: z.uuid(),
  termId: z.uuid(),
  kind: AssignmentKindSchema,
  title: z.string().trim().min(1, "Escribe el título.").max(160),
  instructions: z.string().max(10_000).default(""),
  publication: PublicationSchema,
  publishAt: Instant.nullable(),
  availableFrom: Instant,
  dueAt: Instant,
  closesAt: Instant.nullable(),
  submissionModes: z.array(SubmissionModeSchema).min(1, "Elige al menos una forma de entrega.").max(4),
  maxAttempts: z.number().int().min(0).max(10),
  latePolicy: LatePolicySchema,
  latePenaltyPct: z.number().int().min(0).max(100),
  recipients: RecipientsSchema,
  /** Numérica, cualitativa o rúbrica (examen en línea: Fase 4). Con rúbrica, `maxPoints` lo calcula el servidor. */
  evaluation: z.enum(["numeric", "qualitative", "rubric"]),
  maxPoints: z.number().positive().max(1000),
  rubric: z.array(RubricCriterionInputSchema).max(20).nullable().default(null),
  links: z.array(z.object({ title: z.string().trim().max(120), url: HttpsUrl })).max(20),
  fileIds: z.array(z.uuid()).max(10),
});
export type AssignmentBody = z.input<typeof AssignmentBodySchema>;

const CourseRefSchema = z.object({ id: z.string(), subject: z.string(), group: z.string() });

export const AssignmentSchema = z.object({
  id: z.string(),
  course: CourseRefSchema,
  termId: z.string(),
  kind: AssignmentKindSchema,
  category: z.enum(["homework", "exams", "projects", "participation"]),
  title: z.string(),
  instructions: z.string(),
  publication: PublicationSchema,
  publishAt: z.iso.datetime().nullable(),
  visible: z.boolean(),
  availableFrom: z.iso.datetime(),
  dueAt: z.iso.datetime(),
  closesAt: z.iso.datetime().nullable(),
  submissionModes: z.array(SubmissionModeSchema),
  maxAttempts: z.number().int(),
  latePolicy: LatePolicySchema,
  latePenaltyPct: z.number().int(),
  recipients: RecipientsSchema,
  evaluation: EvaluationSchema,
  maxPoints: z.number(),
  rubric: z.array(RubricCriterionSchema).nullable(),
  links: z.array(z.object({ title: z.string(), url: z.string() })),
  files: z.array(FileInfoSchema),
});
export type Assignment = z.infer<typeof AssignmentSchema>;

/** Resumen para la lista del docente. */
export const TeacherAssignmentSummarySchema = AssignmentSchema.omit({
  instructions: true,
  links: true,
  files: true,
}).extend({
  counts: z.object({ recipients: z.number().int(), submitted: z.number().int(), exempt: z.number().int() }),
});
export type TeacherAssignmentSummary = z.infer<typeof TeacherAssignmentSummarySchema>;

export const ListAssignmentsQuerySchema = z.object({
  courseId: z.uuid().optional(),
  publication: PublicationSchema.optional(),
});

export const StudentStatusSchema = z.enum([
  "pending",
  "overdue",
  "in_person",
  "submitted",
  "late",
  "in_review",
  "revision_requested",
  "graded",
  "exempt",
]);
export type StudentStatus = z.infer<typeof StudentStatusSchema>;
export const GradeCellSchema = z.enum(["EX", "SC", "NE", "PENDING"]);

/** Fila del detalle del docente: un alumno destinatario y su entrega. */
export const RosterRowSchema = z.object({
  student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
  submissionId: z.string().nullable(),
  status: StudentStatusSchema,
  cell: GradeCellSchema,
  versions: z.number().int(),
  lastSubmittedAt: z.iso.datetime().nullable(),
  late: z.boolean(),
  grade: z.object({ id: z.string(), value: z.number(), published: z.boolean(), needsReview: z.boolean() }).nullable(),
});
export const RosterSchema = z.object({ rows: z.array(RosterRowSchema) });
export type Roster = z.infer<typeof RosterSchema>;
export type RosterRow = z.infer<typeof RosterRowSchema>;

export const ExemptionBodySchema = z.object({ studentId: z.string().min(1), exempt: z.boolean() });

// ---------- Entregas ----------

export const SubmissionContentSchema = z.object({
  text: z.string().max(20_000).default(""),
  links: z.array(HttpsUrl).max(10).default([]),
  comment: z.string().max(2000).default(""),
  fileIds: z.array(z.uuid()).max(20).default([]),
});
export type SubmissionContent = z.input<typeof SubmissionContentSchema>;

export const VersionSchema = z.object({
  number: z.number().int(),
  receiptNumber: z.string(),
  late: z.boolean(),
  submittedAt: z.iso.datetime(),
  text: z.string(),
  links: z.array(z.string()),
  comment: z.string(),
  files: z.array(FileInfoSchema),
});
export type Version = z.infer<typeof VersionSchema>;

export const SubmissionDecisionSchema = z.discriminatedUnion("allowed", [
  z.object({ allowed: z.literal(true), late: z.boolean(), revision: z.boolean() }),
  z.object({ allowed: z.literal(false), reason: z.string(), message: z.string() }),
]);

export const SubmissionSchema = z.object({
  id: z.string(),
  status: z.enum(["draft", "submitted", "in_review", "revision_requested", "graded", "exempt"]),
  draft: z
    .object({ text: z.string(), links: z.array(z.string()), comment: z.string(), files: z.array(FileInfoSchema) })
    .nullable(),
  versions: z.array(VersionSchema),
  revision: z.object({ instructions: z.string(), dueAt: z.iso.datetime() }).nullable(),
});
export type Submission = z.infer<typeof SubmissionSchema>;

/** Lo que ve el alumno de una actividad (sin datos de otros alumnos). */
export const StudentAssignmentSchema = z.object({
  assignment: AssignmentSchema.omit({ recipients: true, publication: true, publishAt: true, visible: true }),
  status: StudentStatusSchema,
  effectiveDueAt: z.iso.datetime(),
  submission: SubmissionSchema.nullable(),
  decision: SubmissionDecisionSchema,
  /** Nota publicada (null si no hay o está en borrador). */
  grade: z
    .object({
      value: z.number(),
      qualitativeLevel: z.enum(["excellent", "good", "sufficient", "insufficient"]).nullable(),
      penaltyPct: z.number().int(),
      feedback: z.string(),
      rubricScores: z.record(z.string(), z.number().nullable()).nullable(),
      inRevision: z.boolean(),
    })
    .nullable(),
});
export type StudentAssignment = z.infer<typeof StudentAssignmentSchema>;

export const StudentAssignmentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  kind: AssignmentKindSchema,
  course: CourseRefSchema,
  status: StudentStatusSchema,
  dueAt: z.iso.datetime(),
  effectiveDueAt: z.iso.datetime(),
  hasDraft: z.boolean(),
});
export type StudentAssignmentSummary = z.infer<typeof StudentAssignmentSummarySchema>;

/** Comprobante de entrega (folio). */
export const ReceiptSchema = z.object({
  receiptNumber: z.string(),
  versionNumber: z.number().int(),
  submittedAt: z.iso.datetime(),
  late: z.boolean(),
  studentName: z.string(),
  assignmentTitle: z.string(),
  files: z.array(FileInfoSchema),
  links: z.array(z.string()),
  hasText: z.boolean(),
});
export type Receipt = z.infer<typeof ReceiptSchema>;

/** Entrega vista por el docente al revisar. */
export const TeacherSubmissionSchema = SubmissionSchema.extend({
  student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
  assignmentId: z.string(),
});
export type TeacherSubmission = z.infer<typeof TeacherSubmissionSchema>;

export const RevisionBodySchema = z.object({
  instructions: z.string().trim().min(1, "Escribe qué debe corregir.").max(5000),
  dueAt: Instant,
});
