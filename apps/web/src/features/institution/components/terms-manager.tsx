import { zodResolver } from "@hookform/resolvers/zod";
import { type Term, type TermBody, TermBodySchema } from "@zynex/contracts";
import { CalendarRange, Loader2, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { errorMessage } from "@/lib/api-client";
import { useTermMutations, useTerms } from "../api/institution-api";
import { useTerminology } from "../lib/use-terminology";

const emptyToNull = (v: string) => (v ? v : null);

function formatDate(value: string | null) {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y ?? 0, (m ?? 1) - 1, d ?? 1).toLocaleDateString("es-MX", { dateStyle: "medium" });
}

function TermFormDialog({ term, open, onClose }: { term: Term | null; open: boolean; onClose: () => void }) {
  const t = useTerminology();
  const { create, update } = useTermMutations();
  const mutation = term ? update : create;
  const form = useForm<TermBody>({
    resolver: zodResolver(TermBodySchema),
    values: { name: term?.name ?? "", startsOn: term?.startsOn ?? null, endsOn: term?.endsOn ?? null },
  });
  const { errors } = form.formState;

  const close = () => {
    mutation.reset();
    form.reset();
    onClose();
  };
  const onSubmit = form.handleSubmit((body) => {
    if (mutation.isPending) return;
    if (term) update.mutate({ id: term.id, body }, { onSuccess: close });
    else create.mutate(body, { onSuccess: close });
  });

  return (
    <Dialog open={open} onClose={close} title={term ? `Editar ${t.termLower}` : `Nuevo ${t.termLower}`}>
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormField id="term-name" label="Nombre" hint={`Ej. 1er ${t.termLower}`} error={errors.name?.message}>
          {(a11y) => <Input {...a11y} {...form.register("name")} />}
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="term-start" label="Inicio (opcional)" error={errors.startsOn?.message}>
            {(a11y) => <Input {...a11y} type="date" {...form.register("startsOn", { setValueAs: emptyToNull })} />}
          </FormField>
          <FormField id="term-end" label="Fin (opcional)" error={errors.endsOn?.message}>
            {(a11y) => <Input {...a11y} type="date" {...form.register("endsOn", { setValueAs: emptyToNull })} />}
          </FormField>
        </div>
        {mutation.isError && <Notice tone="error">{errorMessage(mutation.error)}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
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
  );
}

export function TermsManager({ currentTermId }: { currentTermId: string | null }) {
  const t = useTerminology();
  const terms = useTerms();
  const { remove } = useTermMutations();
  const [editing, setEditing] = useState<Term | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Term | null>(null);

  const openForm = (term: Term | null) => {
    setEditing(term);
    setFormOpen(true);
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Los {t.terms.toLowerCase()} organizan las calificaciones del ciclo.
        </p>
        <Button size="sm" onClick={() => openForm(null)}>
          <Plus aria-hidden="true" /> Nuevo {t.termLower}
        </Button>
      </div>

      {terms.isPending ? (
        <LoadingState />
      ) : terms.isError ? (
        <ErrorState error={terms.error} onRetry={() => void terms.refetch()} />
      ) : terms.data.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="size-6" aria-hidden="true" />}
          title={`Aún no hay ${t.terms.toLowerCase()}`}
          description={`Agrega el primer ${t.termLower} del ciclo.`}
        />
      ) : (
        <ul className="grid gap-2">
          {terms.data.map((term) => {
            const start = formatDate(term.startsOn);
            const end = formatDate(term.endsOn);
            return (
              <li
                key={term.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {term.name}
                    {term.id === currentTermId && (
                      <Badge tone="success">
                        <Star className="size-3" aria-hidden="true" /> Actual
                      </Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {start || end ? `${start ?? "Sin inicio"} – ${end ?? "sin fin"}` : "Sin fechas"}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => openForm(term)}>
                    <Pencil aria-hidden="true" /> Editar <span className="sr-only">{term.name}</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      remove.reset();
                      setDeleting(term);
                    }}
                  >
                    <Trash2 aria-hidden="true" /> Borrar <span className="sr-only">{term.name}</span>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <TermFormDialog term={editing} open={formOpen} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
        title={`¿Borrar el ${t.termLower} «${deleting?.name ?? ""}»?`}
        confirmLabel="Borrar"
        destructive
        pending={remove.isPending}
        error={remove.error}
      >
        <p>Esta acción no se puede deshacer. No se puede borrar el {t.termLower} actual.</p>
      </ConfirmDialog>
    </div>
  );
}
