import { z } from "zod";
import { GradeScaleSchema } from "./grading";

export const EducationLevelSchema = z.enum(["primary", "secondary", "university"]);
export type EducationLevel = z.infer<typeof EducationLevelSchema>;

const FormatSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) => v.replace(/^\./, ""))
  .pipe(z.string().regex(/^[a-z0-9]{1,8}$/, "Formato no válido."));

export const InstitutionSettingsSchema = z.object({
  id: z.string(),
  name: z.string(),
  educationLevel: EducationLevelSchema,
  cycleName: z.string(),
  currentTermId: z.string().nullable(),
  gradeScale: GradeScaleSchema,
  passingGrade: z.number(),
  riskThreshold: z.number(),
  attendanceThreshold: z.number().int(),
  decimals: z.number().int(),
  maxFileMb: z.number().int(),
  maxFilesPerSubmission: z.number().int(),
  allowedFormats: z.array(z.string()),
  timezone: z.string(),
});
export type InstitutionSettings = z.infer<typeof InstitutionSettingsSchema>;

/** Cambios de configuración. Si cambia la escala, el servidor convierte el mínimo aprobatorio y el umbral. */
export const UpdateInstitutionBodySchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    educationLevel: EducationLevelSchema,
    cycleName: z.string().trim().min(1).max(40),
    currentTermId: z.string().uuid().nullable(),
    gradeScale: GradeScaleSchema,
    passingGrade: z.number().min(0),
    riskThreshold: z.number().min(0),
    attendanceThreshold: z.number().int().min(0).max(100),
    decimals: z.number().int().min(0).max(2),
    maxFileMb: z.number().int().min(1).max(100),
    maxFilesPerSubmission: z.number().int().min(1).max(20),
    allowedFormats: z.array(FormatSchema).min(1, "Debe haber al menos un formato permitido.").max(40),
    timezone: z.string().min(3).max(60),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios.");
export type UpdateInstitutionBody = z.input<typeof UpdateInstitutionBodySchema>;

const DateOnly = z.iso.date();

export const TermSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.number().int(),
  startsOn: DateOnly.nullable(),
  endsOn: DateOnly.nullable(),
});
export type Term = z.infer<typeof TermSchema>;

export const TermBodySchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre del periodo.").max(40),
  startsOn: DateOnly.nullable(),
  endsOn: DateOnly.nullable(),
});
export type TermBody = z.infer<typeof TermBodySchema>;
