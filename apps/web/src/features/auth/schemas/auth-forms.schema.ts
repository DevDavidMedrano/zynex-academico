import { ChangePasswordBodySchema, UsernameSchema } from "@zynex/contracts";
import { z } from "zod";

export const LoginFormSchema = z.object({
  username: UsernameSchema,
  password: z.string().min(1, "Escribe tu contraseña."),
  rememberMe: z.boolean(),
});
export type LoginFormValues = z.infer<typeof LoginFormSchema>;

/** El cuerpo del contrato más la confirmación, que solo existe en el formulario. */
export const ChangePasswordFormSchema = ChangePasswordBodySchema.and(z.object({ confirmPassword: z.string() })).refine(
  (v) => v.newPassword === v.confirmPassword,
  { path: ["confirmPassword"], message: "Las contraseñas no coinciden." },
);
export type ChangePasswordFormValues = z.infer<typeof ChangePasswordFormSchema>;
