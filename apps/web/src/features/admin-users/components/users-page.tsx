import type { Credential, Role, User } from "@zynex/contracts";
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleSlash,
  KeyRound,
  Pencil,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { CredentialsDialog } from "@/components/credentials/credentials-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "@/lib/labels";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { type UserFilters, useUserMutations, useUsers } from "../api/users-api";
import { UserFormDialog } from "./user-form-dialog";

const PAGE_SIZE = 25;

type PendingAction = { kind: "toggle" | "reset"; user: User } | null;

function UserRow({ user, onEdit, onAction }: { user: User; onEdit: () => void; onAction: (a: PendingAction) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold">{user.fullName}</p>
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          <span className="font-mono">{user.username}</span>
          <Badge>{ROLE_LABELS[user.role]}</Badge>
          {user.active ? (
            <Badge tone="success">
              <CircleCheck className="size-3" aria-hidden="true" /> Activo
            </Badge>
          ) : (
            <Badge tone="danger">
              <CircleSlash className="size-3" aria-hidden="true" /> Inactivo
            </Badge>
          )}
          {user.mustChangePassword && (
            <Badge tone="pending">
              <KeyRound className="size-3" aria-hidden="true" /> Contraseña temporal
            </Badge>
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={onEdit}>
          <Pencil aria-hidden="true" /> Editar <span className="sr-only">a {user.fullName}</span>
        </Button>
        <Button size="sm" variant="outline" onClick={() => onAction({ kind: "reset", user })}>
          <KeyRound aria-hidden="true" /> Restablecer contraseña <span className="sr-only">de {user.fullName}</span>
        </Button>
        <Button size="sm" variant="outline" onClick={() => onAction({ kind: "toggle", user })}>
          {user.active ? <CircleSlash aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          {user.active ? "Desactivar" : "Activar"} <span className="sr-only">a {user.fullName}</span>
        </Button>
      </div>
    </li>
  );
}

export function UsersPage() {
  const [role, setRole] = useState<Role | "">("");
  const [status, setStatus] = useState<"active" | "inactive" | "">("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(search.trim());
  const filters: UserFilters = {
    role: role || undefined,
    status: status || undefined,
    q: q || undefined,
    page,
    pageSize: PAGE_SIZE,
  };
  const users = useUsers(filters);
  const { update, resetPassword } = useUserMutations();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [action, setAction] = useState<PendingAction>(null);
  const [credentials, setCredentials] = useState<Credential[] | null>(null);
  const actionMutation = action?.kind === "reset" ? resetPassword : update;

  const setFilter =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setPage(1);
    };

  const confirmAction = () => {
    if (!action) return;
    if (action.kind === "reset") {
      resetPassword.mutate(action.user.id, {
        onSuccess: (credential) => {
          setAction(null);
          setCredentials([credential]);
        },
      });
    } else {
      update.mutate(
        { id: action.user.id, body: { active: !action.user.active } },
        { onSuccess: () => setAction(null) },
      );
    }
  };

  const total = users.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(role || status || q);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Usuarios"
        description="Alumnos, docentes y administradores de la escuela."
        actions={
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <UserPlus aria-hidden="true" /> Nuevo usuario
          </Button>
        }
      />

      <Card className="grid gap-4 p-4">
        <search className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <div className="grid gap-1.5">
            <Label htmlFor="users-q">Buscar</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="users-q"
                type="search"
                className="pl-9"
                placeholder="Nombre o matrícula"
                value={search}
                onChange={(e) => setFilter(setSearch)(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="users-role">Rol</Label>
            <Select id="users-role" value={role} onChange={(e) => setFilter(setRole)(e.target.value as Role | "")}>
              <option value="">Todos</option>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="users-status">Estado</Label>
            <Select
              id="users-status"
              value={status}
              onChange={(e) => setFilter(setStatus)(e.target.value as "active" | "inactive" | "")}
            >
              <option value="">Todos</option>
              <option value="active">Activos</option>
              <option value="inactive">Inactivos</option>
            </Select>
          </div>
        </search>

        {users.isPending ? (
          <LoadingState />
        ) : users.isError ? (
          <ErrorState error={users.error} onRetry={() => void users.refetch()} />
        ) : users.data.items.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" aria-hidden="true" />}
            title={hasFilters ? "Ningún usuario coincide con los filtros" : "Aún no hay usuarios"}
            description={
              hasFilters
                ? "Prueba con otra búsqueda o quita los filtros."
                : "Crea usuarios uno por uno o impórtalos desde un CSV."
            }
          />
        ) : (
          <>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {total} {total === 1 ? "usuario" : "usuarios"}
              {users.isFetching && " · actualizando…"}
            </p>
            <ul className="divide-y divide-border rounded-md border border-border">
              {users.data.items.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  onEdit={() => {
                    setEditing(user);
                    setFormOpen(true);
                  }}
                  onAction={(a) => {
                    update.reset();
                    resetPassword.reset();
                    setAction(a);
                  }}
                />
              ))}
            </ul>
            {pages > 1 && (
              <nav aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1 || users.isFetching}
                  onClick={() => setPage((p) => p - 1)}
                >
                  <ChevronLeft aria-hidden="true" /> Anterior
                </Button>
                <span className="text-sm">
                  Página {page} de {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages || users.isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente <ChevronRight aria-hidden="true" />
                </Button>
              </nav>
            )}
          </>
        )}
      </Card>

      <UserFormDialog
        user={editing}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onCreated={(credential) => setCredentials([credential])}
      />

      <ConfirmDialog
        open={action !== null}
        onClose={() => setAction(null)}
        onConfirm={confirmAction}
        title={
          action?.kind === "reset"
            ? "¿Restablecer la contraseña?"
            : action?.user.active
              ? "¿Desactivar la cuenta?"
              : "¿Activar la cuenta?"
        }
        confirmLabel={action?.kind === "reset" ? "Restablecer" : action?.user.active ? "Desactivar" : "Activar"}
        destructive={action?.kind === "toggle" && action.user.active}
        pending={actionMutation.isPending}
        error={actionMutation.error}
      >
        {action?.kind === "reset" ? (
          <p>
            Se generará una contraseña temporal nueva para <strong>{action.user.fullName}</strong> (
            {action.user.username}). La actual dejará de funcionar y deberá cambiarla al entrar.
          </p>
        ) : action?.user.active ? (
          <p>
            <strong>{action.user.fullName}</strong> no podrá iniciar sesión y se cerrarán sus sesiones abiertas. Sus
            datos se conservan y puedes volver a activarla.
          </p>
        ) : (
          <p>
            <strong>{action?.user.fullName}</strong> podrá volver a iniciar sesión.
          </p>
        )}
      </ConfirmDialog>

      <CredentialsDialog items={credentials} onClose={() => setCredentials(null)} />
    </div>
  );
}
