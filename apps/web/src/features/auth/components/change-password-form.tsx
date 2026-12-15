import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/api-client";
import { useChangePassword } from "../api/auth-api";
import { ChangePasswordFormSchema, type ChangePasswordFormValues } from "../schemas/auth-forms.schema";
import { PasswordInput } from "./password-input";

export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const change = useChangePassword();
  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(ChangePasswordFormSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(({ currentPassword, newPassword }) => {
    if (change.isPending) return;
    change.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          form.reset();
          onDone?.();
        },
      },
    );
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="pw-current" label="Contraseña actual" error={errors.currentPassword?.message}>
        {(a11y) => <PasswordInput {...a11y} {...form.register("currentPassword")} autoComplete="current-password" />}
      </FormField>
      <FormField
        id="pw-new"
        label="Nueva contraseña"
        hint="Mínimo 8 caracteres, con al menos una letra y un número."
        error={errors.newPassword?.message}
      >
        {(a11y) => <PasswordInput {...a11y} {...form.register("newPassword")} autoComplete="new-password" />}
      </FormField>
      <FormField id="pw-confirm" label="Confirma la nueva contraseña" error={errors.confirmPassword?.message}>
        {(a11y) => <PasswordInput {...a11y} {...form.register("confirmPassword")} autoComplete="new-password" />}
      </FormField>

      {change.isError && <Notice tone="error">{errorMessage(change.error)}</Notice>}
      {change.isSuccess && <Notice tone="success">Tu contraseña se cambió correctamente.</Notice>}

      <Button type="submit" disabled={change.isPending} className="justify-self-start">
        {change.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
        Cambiar contraseña
      </Button>
    </form>
  );
}
