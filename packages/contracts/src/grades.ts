import { z } from "zod";

/** Puntos con hasta 3 decimales (ADR 0003). */
export const PointsSchema = z
  .number()
  .min(0)
  .max(1000)
  .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "Usa como máximo 3 decimales.");

export const CategorySchema = z.enum(["homework", "exams", "projects", "participation"]);
export type Category = z.infer<typeof CategorySchema>;
export const QualitativeLevelSchema = z.enum(["excellent", "good", "sufficient", "insufficient"]);
export type QualitativeLevel = z.infer<typeof QualitativeLevelSchema>;

export const RubricCriterionSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  max: z.number(),
});
export type RubricCriterion = z.infer<typeof RubricCriterionSchema>;

export const RubricCriterionInputSchema = z.object({
  /** Se conserva el id al editar para que las notas sigan ligadas al criterio. */
  id: z.string().max(40).optional(),
  name: z.string().trim().min(1, "Escribe el criterio.").max(120),
  description: z.string().trim().max(500).default(""),
  max: PointsSchema.refine((v) => v > 0, "El máximo debe ser mayor que 0."),
});

// ---------- Calificar ----------

/** Una de tres formas según la evaluación de la actividad. `publish` = publicar ahora (si no, queda en borrador). */
export const GradeBodySchema = z.object({
  assignmentId: z.uuid(),
  studentId: z.string().min(1),
  points: PointsSchema.optional(),
  qualitativeLevel: QualitativeLevelSchema.optional(),
  rubricScores: z
    .record(z.string().max(40), PointsSchema)
    .refine((r) => Object.keys(r).length <= 20, "La rúbrica admite como máximo 20 criterios.")
    .optional(),
  feedback: z.string().max(5000).default(""),
  privateNote: z.string().max(5000).default(""),
  publish: z.boolean(),
});
export type GradeBody = z.input<typeof GradeBodySchema>;

export const GradeSchema = z.object({
  id: z.string(),
  assignmentId: z.string(),
  studentId: z.string(),
  points: z.number(),
  maxPoints: z.number(),
  /** En la escala de la institución, sin redondear (la interfaz redondea con los decimales de la escuela). */
  value: z.number(),
  rubricScores: z.record(z.string(), z.number().nullable()).nullable(),
  qualitativeLevel: QualitativeLevelSchema.nullable(),
  feedback: z.string(),
  privateNote: z.string(),
  published: z.boolean(),
  gradedVersion: z.number().int().nullable(),
  late: z.boolean(),
  penaltyPct: z.number().int(),
  needsReview: z.boolean(),
  gradedAt: z.iso.datetime(),
});
export type Grade = z.infer<typeof GradeSchema>;

export const GradeLookupQuerySchema = z.object({ assignmentId: z.uuid(), studentId: z.string().min(1) });
export const GradeLookupSchema = z.object({ grade: GradeSchema.nullable() });

export const PublishGradesBodySchema = z.object({ gradeIds: z.array(z.uuid()).min(1).max(500) });
export const PublishResultSchema = z.object({ published: z.number().int() });

// ---------- Bandeja «Evaluaciones» ----------

export const InboxStatusSchema = z.enum(["to_grade", "draft", "revision", "graded", "all"]);
export const InboxQuerySchema = z.object({
  courseId: z.uuid().optional(),
  assignmentId: z.uuid().optional(),
  termId: z.uuid().optional(),
  status: InboxStatusSchema.default("to_grade"),
  q: z.string().trim().max(60).optional(),
  order: z.enum(["oldest", "newest"]).default("oldest"),
});
export const InboxRowSchema = z.object({
  submissionId: z.string(),
  assignment: z.object({ id: z.string(), title: z.string(), courseLabel: z.string() }),
  student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
  version: z.number().int(),
  lastSubmittedAt: z.iso.datetime(),
  late: z.boolean(),
  submissionStatus: z.string(),
  /** Examen en línea: se revisa desde los resultados del examen, no desde la pantalla de la entrega. */
  isQuiz: z.boolean(),
  grade: z.object({ id: z.string(), value: z.number(), published: z.boolean(), needsReview: z.boolean() }).nullable(),
});
export type InboxRow = z.infer<typeof InboxRowSchema>;
export const InboxSchema = z.object({ rows: z.array(InboxRowSchema) });

// ---------- Concentrado y ponderación ----------

export const WeightingSchema = z.object({
  homework: z.number().int().min(0).max(100),
  exams: z.number().int().min(0).max(100),
  projects: z.number().int().min(0).max(100),
  participation: z.number().int().min(0).max(100),
});
export type Weighting = z.infer<typeof WeightingSchema>;
export const WeightingBodySchema = WeightingSchema.refine(
  (w) => w.homework + w.exams + w.projects + w.participation === 100,
  "Los pesos deben sumar 100.",
);

export const GradeMarkSchema = z.enum(["EX", "SC", "NE", "PENDING"]);
export const CategoryResultSchema = z.object({
  category: CategorySchema,
  weight: z.number().int(),
  average: z.number().nullable(),
  contribution: z.number().nullable(),
});

export const GradebookSchema = z.object({
  course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
  weighting: WeightingSchema,
  assignments: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      category: CategorySchema,
      dueAt: z.iso.datetime(),
      maxPoints: z.number(),
    }),
  ),
  students: z.array(
    z.object({
      id: z.string(),
      fullName: z.string(),
      username: z.string(),
      cells: z.array(
        z.object({
          assignmentId: z.string(),
          value: z.number().nullable(),
          draft: z.boolean(),
          mark: GradeMarkSchema.nullable(),
        }),
      ),
      final: z.number().nullable(),
      atRisk: z.boolean(),
    }),
  ),
  /** Promedio del grupo por actividad (solo notas existentes). */
  averages: z.array(z.object({ assignmentId: z.string(), value: z.number().nullable() })),
});
export type Gradebook = z.infer<typeof GradebookSchema>;
export const GradebookQuerySchema = z.object({ termId: z.uuid().optional() });

// ---------- Calificaciones del alumno (solo publicadas) ----------

export const MyGradesSchema = z.object({
  average: z.number().nullable(),
  courses: z.array(
    z.object({
      course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
      final: z.number().nullable(),
      categories: z.array(CategoryResultSchema),
      items: z.array(
        z.object({
          assignmentId: z.string(),
          title: z.string(),
          category: CategorySchema,
          dueAt: z.iso.datetime(),
          status: z.string(),
          value: z.number().nullable(),
          qualitativeLevel: QualitativeLevelSchema.nullable(),
          penaltyPct: z.number().int(),
          inRevision: z.boolean(),
          feedback: z.string(),
          rubric: z
            .array(
              z.object({ name: z.string(), description: z.string(), max: z.number(), points: z.number().nullable() }),
            )
            .nullable(),
        }),
      ),
    }),
  ),
});
export type MyGrades = z.infer<typeof MyGradesSchema>;

// ---------- Plantillas de rúbrica ----------

export const RubricTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  criteria: z.array(z.object({ name: z.string(), description: z.string(), max: z.number() })),
});
export type RubricTemplate = z.infer<typeof RubricTemplateSchema>;
export const RubricTemplateBodySchema = z.object({
  name: z.string().trim().min(1, "Escribe un nombre.").max(80),
  criteria: z
    .array(RubricCriterionInputSchema.omit({ id: true }))
    .min(1)
    .max(20),
});
