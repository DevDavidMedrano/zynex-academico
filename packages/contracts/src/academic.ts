import { z } from "zod";
import { CredentialSchema } from "./identity";

const NameSchema = z.string().trim().min(1, "Escribe un nombre.").max(60);

export const GroupSchema = z.object({ id: z.string(), name: z.string(), coursesCount: z.number().int() });
export type Group = z.infer<typeof GroupSchema>;
export const SubjectSchema = z.object({ id: z.string(), name: z.string(), coursesCount: z.number().int() });
export type Subject = z.infer<typeof SubjectSchema>;
export const NamedBodySchema = z.object({ name: NameSchema });

const PersonRefSchema = z.object({ id: z.string(), fullName: z.string(), username: z.string() });

export const CourseSchema = z.object({
  id: z.string(),
  subject: z.object({ id: z.string(), name: z.string() }),
  group: z.object({ id: z.string(), name: z.string() }),
  teacher: PersonRefSchema,
  studentsCount: z.number().int(),
});
export type Course = z.infer<typeof CourseSchema>;

export const CourseDetailSchema = CourseSchema.extend({
  students: z.array(PersonRefSchema.extend({ active: z.boolean() })),
});
export type CourseDetail = z.infer<typeof CourseDetailSchema>;

export const CreateCourseBodySchema = z.object({
  subjectId: z.string().uuid(),
  groupId: z.string().uuid(),
  teacherId: z.string().min(1),
});
export const UpdateCourseBodySchema = z.object({ teacherId: z.string().min(1) });
export const EnrollBodySchema = z.object({ studentIds: z.array(z.string().min(1)).min(1).max(500) });

// ---------- Importación CSV (el navegador convierte el CSV en filas; el servidor las valida todas) ----------

export const ImportKindSchema = z.enum(["users", "courses", "enrollments"]);
export type ImportKind = z.infer<typeof ImportKindSchema>;

const cell = z.string().trim().max(120, "Máximo 120 caracteres por celda.");
/** Las claves van en inglés; el navegador traduce los encabezados en español del CSV (matricula, nombre, rol…). */
export const UserImportRowSchema = z.object({ username: cell, fullName: cell, role: cell });
export const CourseImportRowSchema = z.object({ subject: cell, group: cell, teacher: cell });
export const EnrollmentImportRowSchema = z.object({ username: cell, subject: cell, group: cell });

export const IMPORT_MAX_ROWS = 2000;
/** Menos filas para usuarios: cada alta calcula un hash de contraseña (lento a propósito). */
export const IMPORT_MAX_USER_ROWS = 500;

export const ImportRequestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("users"),
    dryRun: z.boolean(),
    rows: z.array(UserImportRowSchema).min(1).max(IMPORT_MAX_USER_ROWS),
  }),
  z.object({
    kind: z.literal("courses"),
    dryRun: z.boolean(),
    rows: z.array(CourseImportRowSchema).min(1).max(IMPORT_MAX_ROWS),
  }),
  z.object({
    kind: z.literal("enrollments"),
    dryRun: z.boolean(),
    rows: z.array(EnrollmentImportRowSchema).min(1).max(IMPORT_MAX_ROWS),
  }),
]);
export type ImportRequest = z.infer<typeof ImportRequestSchema>;

export const ImportResultSchema = z.object({
  dryRun: z.boolean(),
  applied: z.boolean(),
  errors: z.array(z.object({ row: z.number().int(), message: z.string() })),
  created: z.object({
    users: z.number().int(),
    groups: z.number().int(),
    subjects: z.number().int(),
    courses: z.number().int(),
    enrollments: z.number().int(),
  }),
  skipped: z.number().int(),
  credentials: z.array(CredentialSchema),
});
export type ImportResult = z.infer<typeof ImportResultSchema>;
