import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, LogIn } from "lucide-react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/api-client";
import { useSignIn } from "../api/auth-api";
import { LoginFormSchema, type LoginFormValues } from "../schemas/auth-forms.schema";
import { Brand } from "./brand";
import { PasswordInput } from "./password-input";

export function LoginPage() {
  const navigate = useNavigate();
  const signIn = useSignIn();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(LoginFormSchema),
    defaultValues: { username: "", password: "", rememberMe: false },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    if (signIn.isPending) return;
    signIn.mutate(values, { onSuccess: () => void navigate({ to: "/" }) });
  });

  return (
    <div className="grid min-h-screen bg-sidebar md:grid-cols-[1fr_minmax(0,30rem)]">
      <section className="hidden flex-col justify-between p-10 text-white md:flex" aria-hidden="true">
        <Brand />
        <div className="max-w-md">
          <p className="text-3xl font-extrabold leading-tight">
            Gestión y seguimiento académico, <span className="text-primary">en un solo lugar.</span>
          </p>
          <p className="mt-3 text-sidebar-foreground">Actividades, entregas, calificaciones y asistencia.</p>
        </div>
        <p className="text-xs text-sidebar-foreground/60">ZYNEX Académico v1.0</p>
      </section>

      <main className="grid place-items-center bg-background px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 rounded-lg bg-sidebar px-4 py-3 text-white md:hidden">
            <Brand />
          </div>
          <h1 className="text-2xl font-extrabold">Iniciar sesión</h1>
          <p className="mb-6 text-muted-foreground">Entra con los datos que te dio tu escuela.</p>

          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            <FormField id="login-username" label="Matrícula o número de empleado" error={errors.username?.message}>
              {(a11y) => (
                <Input
                  {...a11y}
                  {...form.register("username")}
                  autoComplete="username"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="Ej. ZX-2026-0001"
                />
              )}
            </FormField>
            <FormField id="login-password" label="Contraseña" error={errors.password?.message}>
              {(a11y) => <PasswordInput {...a11y} {...form.register("password")} autoComplete="current-password" />}
            </FormField>

            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" {...form.register("rememberMe")} className="mt-0.5 size-4 accent-foreground" />
              <span>
                Mantener la sesión iniciada en este equipo
                <span className="block text-xs text-muted-foreground">No la marques en computadoras compartidas.</span>
              </span>
            </label>

            {signIn.isError && <Notice tone="error">{errorMessage(signIn.error)}</Notice>}

            <Button type="submit" size="lg" disabled={signIn.isPending}>
              {signIn.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <LogIn aria-hidden="true" />
              )}
              {signIn.isPending ? "Entrando…" : "Entrar"}
            </Button>
          </form>

          <p className="mt-6 text-sm text-muted-foreground">
            ¿Olvidaste tu contraseña? Pide a la dirección de tu escuela que la restablezca.
          </p>
        </div>
      </main>
    </div>
  );
}
