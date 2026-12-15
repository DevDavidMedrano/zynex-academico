import { zodResolver } from "@hookform/resolvers/zod";
import { NamedBodySchema } from "@zynex/contracts";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { errorMessage } from "@/lib/api-client";
import { type CatalogKind, useCatalog, useCatalogMutations } from "../api/academic-api";

type NamedItem = { id: string; name: string; coursesCount: number };
type NameForm = z.infer<typeof NamedBodySchema>;

/** Lista de grupos o materias con alta, renombrado y borrado. `noun` es la palabra en singular («grupo», «materia»). */
export function CatalogCard({
  kind,
  title,
  noun,
  feminine = false,
}: {
  kind: CatalogKind;
  title: string;
  noun: string;
  feminine?: boolean;
}) {
  const list = useCatalog(kind);
  const { create, rename, remove } = useCatalogMutations(kind);
  const [editing, setEditing] = useState<NamedItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<NamedItem | null>(null);
  const mutation = editing ? rename : create;
  const article = feminine ? "la" : "el";
  const newWord = feminine ? "Nueva" : "Nuevo";

  const form = useForm<NameForm>({ resolver: zodResolver(NamedBodySchema), values: { name: editing?.name ?? "" } });
  const formId = `${kind}-name`;

  const openForm = (item: NamedItem | null) => {
    create.reset();
    rename.reset();
    setEditing(item);
    setFormOpen(true);
  };
  const close = () => {
    form.reset();
    setFormOpen(false);
  };
  const onSubmit = form.handleSubmit(({ name }) => {
    if (mutation.isPending) return;
    if (editing) rename.mutate({ id: editing.id, name }, { onSuccess: close });
    else create.mutate(name, { onSuccess: close });
  });

  return (
    <Card className="grid content-start gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>{title}</CardTitle>
        <Button size="sm" onClick={() => openForm(null)}>
          <Plus aria-hidden="true" /> {newWord} {noun}
        </Button>
      </div>

      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState
          title={`Aún no hay ${title.toLowerCase()}`}
          description={`Agrega ${feminine ? "la primera" : "el primero"}.`}
        />
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {list.data.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <span className="min-w-0">
                <span className="block font-semibold">{item.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {item.coursesCount === 0
                    ? "Sin clases"
                    : `${item.coursesCount} ${item.coursesCount === 1 ? "clase" : "clases"}`}
                </span>
              </span>
              <span className="flex gap-1.5">
                <Button size="sm" variant="outline" onClick={() => openForm(item)}>
                  <Pencil aria-hidden="true" /> Renombrar <span className="sr-only">{item.name}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    remove.reset();
                    setDeleting(item);
                  }}
                >
                  <Trash2 aria-hidden="true" /> Borrar <span className="sr-only">{item.name}</span>
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={formOpen} onClose={close} title={editing ? `Renombrar ${noun}` : `${newWord} ${noun}`}>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField id={formId} label="Nombre" error={form.formState.errors.name?.message}>
            {(a11y) => <Input {...a11y} {...form.register("name")} autoComplete="off" />}
          </FormField>
          {mutation.isError && <Notice tone="error">{errorMessage(mutation.error)}</Notice>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              Guardar
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        title={`¿Borrar ${article} ${noun} «${deleting?.name ?? ""}»?`}
        confirmLabel="Borrar"
        destructive
        pending={remove.isPending}
        error={remove.error}
      >
        <p>Esta acción no se puede deshacer. Solo se puede borrar si no tiene clases.</p>
      </ConfirmDialog>
    </Card>
  );
}
