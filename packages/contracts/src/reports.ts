import { z } from "zod";

export const FollowUpReasonSchema = z.enum(["low_average", "attendance", "missing_work"]);
export type FollowUpReason = z.infer<typeof FollowUpReasonSchema>;

export const FollowUpQuerySchema = z.object({
  courseId: z.uuid().optional(),
  /** uuid de un periodo, «all» = todo el ciclo; sin valor = periodo actual. */
  termId: z.union([z.uuid(), z.literal("all")]).optional(),
  onlyAtRisk: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export const FollowUpReportSchema = z.object({
  thresholds: z.object({ risk: z.number(), attendance: z.number(), missingWork: z.number().int() }),
  kpis: z.object({
    average: z.number().nullable(),
    attendance: z.number().nullable(),
    delivery: z.number().nullable(),
    atRisk: z.number().int(),
  }),
  rows: z.array(
    z.object({
      course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
      student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
      /** Final ponderado del periodo (incluye borradores: solo lo ve el docente). */
      final: z.number().nullable(),
      attendance: z.number().nullable(),
      delivery: z.number().nullable(),
      missing: z.number().int(),
      pending: z.number().int(),
      reasons: z.array(FollowUpReasonSchema),
    }),
  ),
});
export type FollowUpReport = z.infer<typeof FollowUpReportSchema>;

export const TeacherDashboardSchema = z.object({
  atRisk: z.number().int(),
  /** Pares alumno × actividad vencidos sin entregar. */
  missingWork: z.number().int(),
  openRevisions: z.number().int(),
});
export type TeacherDashboard = z.infer<typeof TeacherDashboardSchema>;
