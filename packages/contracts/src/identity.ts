import { z } from "zod";

export const ROLE_VALUES = ["student", "teacher", "institution_admin", "platform_admin"] as const;
export const RoleSchema = z.enum(ROLE_VALUES);
export type Role = z.infer<typeof RoleSchema>;

/** Roles que el administrador de la escuela puede asignar. */
export const AssignableRoleSchema = z.enum(["student", "teacher", "institution_admin"]);

/** Matrícula o número de empleado: 3 a 30 caracteres, letras, números, punto, guion o guion bajo. */
export const UsernameSchema = z
  .string()
  .trim()
  .min(3, "Mínimo 3 caracteres.")
  .max(30, "Máximo 30 caracteres.")
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, "Solo letras, números, punto, guion o guion bajo.");

/** Política de contraseñas (se valida otra vez en el servidor). */
export const PasswordSchema = z
  .string()
  .min(8, "Mínimo 8 caracteres.")
  .max(128, "Máximo 128 caracteres.")
  .regex(/[A-Za-z]/, "Debe incluir al menos una letra.")
  .regex(/\d/, "Debe incluir al menos un número.");

export const FullNameSchema = z.string().trim().min(3, "Escribe el nombre completo.").max(120);

export const MeSchema = z.object({
  id: z.string(),
  username: z.string(),
  fullName: z.string(),
  role: RoleSchema,
  institutionId: z.string(),
  mustChangePassword: z.boolean(),
});
export type Me = z.infer<typeof MeSchema>;

export const UserSchema = z.object({
  id: z.string(),
  username: z.string(),
  fullName: z.string(),
  role: RoleSchema,
  active: z.boolean(),
  mustChangePassword: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const UserListSchema = z.object({
  items: z.array(UserSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});

export const ListUsersQuerySchema = z.object({
  role: RoleSchema.optional(),
  q: z.string().trim().max(60).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const CreateUserBodySchema = z.object({
  username: UsernameSchema,
  fullName: FullNameSchema,
  role: AssignableRoleSchema,
});
export type CreateUserBody = z.infer<typeof CreateUserBodySchema>;

export const UpdateUserBodySchema = z
  .object({ fullName: FullNameSchema, role: AssignableRoleSchema, active: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "No hay cambios.");
export type UpdateUserBody = z.infer<typeof UpdateUserBodySchema>;

/** Credenciales temporales: se muestran una sola vez al administrador. */
export const CredentialSchema = z.object({
  username: z.string(),
  fullName: z.string(),
  temporaryPassword: z.string(),
});
export type Credential = z.infer<typeof CredentialSchema>;

export const CreatedUserSchema = z.object({ user: UserSchema, credential: CredentialSchema });

export const ChangePasswordBodySchema = z
  .object({ currentPassword: z.string().min(1, "Escribe tu contraseña actual."), newPassword: PasswordSchema })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "La nueva contraseña debe ser distinta de la actual.",
  });
export type ChangePasswordBody = z.infer<typeof ChangePasswordBodySchema>;
