import { z } from "zod";

export const AttendanceStatusSchema = z.enum(["present", "late", "absent", "excused"]);
export type AttendanceStatus = z.infer<typeof AttendanceStatusSchema>;
const DateOnly = z.iso.date();

export const AttendanceSummarySchema = z.object({
  present: z.number().int(),
  late: z.number().int(),
  absent: z.number().int(),
  excused: z.number().int(),
  total: z.number().int(),
  /** % exacto; null sin registros. */
  percentage: z.number().nullable(),
});
export type AttendanceSummary = z.infer<typeof AttendanceSummarySchema>;

export const RollCallQuerySchema = z.object({ date: DateOnly });
export const RollCallSchema = z.object({
  date: DateOnly,
  /** Hoy en la zona de la escuela (no se registran fechas posteriores). */
  today: DateOnly,
  saved: z.boolean(),
  students: z.array(
    z.object({ id: z.string(), fullName: z.string(), username: z.string(), status: AttendanceStatusSchema.nullable() }),
  ),
});
export type RollCall = z.infer<typeof RollCallSchema>;

export const RollCallBodySchema = z.object({
  date: DateOnly,
  entries: z
    .array(z.object({ studentId: z.string().min(1), status: AttendanceStatusSchema }))
    .min(1)
    .max(200),
});
export type RollCallBody = z.infer<typeof RollCallBodySchema>;

/** termId: un periodo; «all»: todo el ciclo; sin valor: el periodo actual. */
export const AttendanceRangeQuerySchema = z.object({ termId: z.union([z.uuid(), z.literal("all")]).optional() });

export const CourseAttendanceSchema = z.object({
  threshold: z.number(),
  dates: z.array(DateOnly),
  students: z.array(
    z.object({
      id: z.string(),
      fullName: z.string(),
      username: z.string(),
      summary: AttendanceSummarySchema,
      records: z.record(z.string(), AttendanceStatusSchema),
    }),
  ),
});
export type CourseAttendance = z.infer<typeof CourseAttendanceSchema>;

export const MyAttendanceSchema = z.object({
  threshold: z.number(),
  overall: AttendanceSummarySchema,
  courses: z.array(
    z.object({
      course: z.object({ id: z.string(), subject: z.string(), group: z.string() }),
      summary: AttendanceSummarySchema,
    }),
  ),
  /** Faltas, retardos y justificadas, de la más reciente a la más antigua. */
  incidents: z.array(
    z.object({
      date: DateOnly,
      course: z.object({ subject: z.string(), group: z.string() }),
      status: AttendanceStatusSchema,
    }),
  ),
});
export type MyAttendance = z.infer<typeof MyAttendanceSchema>;
