import { zodResolver } from "@hookform/resolvers/zod";
import { type CreateUserBody, CreateUserBodySchema, type Credential, type User } from "@zynex/contracts";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { errorMessage } from "@/lib/api-client";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/labels";
import { useUserMutations } from "../api/users-api";

/** En edición la matrícula no cambia: solo se validan nombre y rol. */
const EditUserFormSchema = CreateUserBodySchema.pick({ fullName: true, role: true }).extend({ username: z.string() });

/** Alta (con matrícula) o edición (nombre y rol) de un usuario. */
export function UserFormDialog({
  user,
  open,
  onClose,
  onCreated,
}: {
  user: User | null;
  open: boolean;
  onClose: () => void;
  onCreated: (credential: Credential) => void;
}) {
  const { create, update } = useUserMutations();
  const mutation = user ? update : create;
  const editableRole = user?.role === "platform_admin" ? "institution_admin" : user?.role;
  const form = useForm<CreateUserBody>({
    resolver: zodResolver(user ? EditUserFormSchema : CreateUserBodySchema),
    values: { username: user?.username ?? "", fullName: user?.fullName ?? "", role: editableRole ?? "student" },
  });
  const { errors } = form.formState;

  const close = () => {
    mutation.reset();
    form.reset();
    onClose();
  };

  const onSubmit = form.handleSubmit(({ username, fullName, role }) => {
    if (mutation.isPending) return;
    if (user) {
      update.mutate({ id: user.id, body: { fullName, role } }, { onSuccess: close });
    } else {
      create.mutate(
        { username, fullName, role },
        {
          onSuccess: ({ credential }) => {
            close();
            onCreated(credential);
          },
        },
      );
    }
  });

  return (
    <Dialog
      open={open}
      onClose={close}
      title={user ? "Editar usuario" : "Nuevo usuario"}
      description={user ? `Matrícula ${user.username}` : "Se generará una contraseña temporal para entregarla."}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {!user && (
          <FormField
            id="user-username"
            label="Matrícula o número de empleado"
            hint="Con ella inicia sesión. No se puede cambiar después."
            error={errors.username?.message}
          >
            {(a11y) => (
              <Input {...a11y} {...form.register("username")} autoCapitalize="characters" spellCheck={false} />
            )}
          </FormField>
        )}
        <FormField id="user-name" label="Nombre completo" error={errors.fullName?.message}>
          {(a11y) => <Input {...a11y} {...form.register("fullName")} autoComplete="off" />}
        </FormField>
        <FormField id="user-role" label="Rol" error={errors.role?.message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("role")}>
              {ASSIGNABLE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {mutation.isError && <Notice tone="error">{errorMessage(mutation.error)}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {user ? "Guardar cambios" : "Crear usuario"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
