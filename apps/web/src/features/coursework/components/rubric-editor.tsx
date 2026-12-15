import { type RubricTemplate, RubricTemplateBodySchema } from "@zynex/contracts";
import { ArrowDown, ArrowUp, BookmarkPlus, Loader2, Plus, X } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { createPortal } from "react-dom";
import { type UseFormReturn, useFieldArray, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { useRubricTemplates, useSaveRubricTemplate } from "@/features/grading/api/grading-api";
import { formatPoints } from "@/features/grading/lib/format";
import { errorMessage } from "@/lib/api-client";
import { type AssignmentFormOutput, type AssignmentFormValues, rubricTotal } from "../schemas/assignment-form.schema";

const MAX_CRITERIA = 20;

/** Guardar los criterios actuales como plantilla de la escuela (beta app.js:1810-1816). */
function SaveTemplateDialog({
  open,
  onClose,
  criteria,
  defaultName,
}: {
  open: boolean;
  onClose: () => void;
  criteria: AssignmentFormValues["rubric"];
  defaultName: string;
}) {
  const id = useId();
  const save = useSaveRubricTemplate();
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const close = () => {
    save.reset();
    setError(null);
    setSaved(null);
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // Los eventos de React cruzan el portal: sin esto, el envío llegaría al formulario de la actividad.
    e.stopPropagation();
    if (save.isPending) return;
    const parsed = RubricTemplateBodySchema.safeParse({
      name,
      criteria: criteria.map((c) => ({ name: c.name, description: c.description, max: c.max })),
    });
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      setError(
        first?.path[0] === "name"
          ? first.message
          : "Completa el nombre y el máximo de cada criterio antes de guardarlos.",
      );
      return;
    }
    setError(null);
    save.mutate(parsed.data, { onSuccess: (t) => setSaved(t.name) });
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Guardar como plantilla"
      description="La plantilla queda disponible para todos los docentes de la escuela."
    >
      {saved ? (
        <div className="grid gap-4">
          <Notice tone="success">Plantilla «{saved}» guardada.</Notice>
          <div className="flex justify-end">
            <Button onClick={close}>Listo</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormField id={`${id}-name`} label="Nombre de la plantilla" error={error ?? undefined}>
            {(a11y) => <Input {...a11y} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />}
          </FormField>
          <p className="text-sm text-muted-foreground">
            {criteria.length} {criteria.length === 1 ? "criterio" : "criterios"} · {formatPoints(rubricTotal(criteria))}{" "}
            puntos
          </p>
          {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={save.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <BookmarkPlus aria-hidden="true" />
              )}
              Guardar plantilla
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/**
 * Editor de criterios de la rúbrica dentro del creador de actividades (beta app.js:1786-1817): criterio, descripción y
 * máximo; el puntaje de la actividad es la suma (lo recalcula el servidor).
 */
export function RubricEditor({
  form,
  hasGrades,
}: {
  form: UseFormReturn<AssignmentFormValues, unknown, AssignmentFormOutput>;
  hasGrades: boolean;
}) {
  const id = useId();
  const { fields, append, remove, move, replace } = useFieldArray({ control: form.control, name: "rubric" });
  const values = useWatch({ control: form.control, name: "rubric" });
  const title = useWatch({ control: form.control, name: "title" });
  const templates = useRubricTemplates();
  const [pending, setPending] = useState<RubricTemplate | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const errors = form.formState.errors;
  const total = rubricTotal(values);

  const apply = (t: RubricTemplate) => {
    replace(t.criteria.map((c) => ({ criterionId: "", name: c.name, description: c.description, max: c.max })));
    setPending(null);
  };
  const onTemplate = (templateId: string) => {
    const t = templates.data?.find((x) => x.id === templateId);
    if (!t) return;
    if (values.some((c) => c.name.trim() !== "")) setPending(t);
    else apply(t);
  };

  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-end">
        <div className="grid min-w-0 gap-1.5 sm:w-80">
          <Label htmlFor={`${id}-template`}>Aplicar plantilla</Label>
          <Select
            id={`${id}-template`}
            value=""
            disabled={!templates.data?.length}
            onChange={(e) => onTemplate(e.target.value)}
          >
            <option value="">
              {templates.isPending
                ? "Cargando plantillas…"
                : templates.isError
                  ? "No se pudieron cargar"
                  : templates.data.length === 0
                    ? "Aún no hay plantillas"
                    : "Elige una plantilla…"}
            </option>
            {templates.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.criteria.length} {t.criteria.length === 1 ? "criterio" : "criterios"})
              </option>
            ))}
          </Select>
        </div>
        <Button type="button" variant="outline" onClick={() => setSaveOpen(true)} disabled={values.length === 0}>
          <BookmarkPlus aria-hidden="true" /> Guardar como plantilla
        </Button>
      </div>

      <ol className="grid gap-3">
        {fields.map((field, i) => {
          const e = errors.rubric?.[i];
          return (
            <li key={field.id} className="grid min-w-0 gap-3 rounded-md border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold">Criterio {i + 1}</span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                    aria-label={`Subir el criterio ${i + 1}`}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => move(i, i + 1)}
                    disabled={i === fields.length - 1}
                    aria-label={`Bajar el criterio ${i + 1}`}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-destructive-strong"
                    onClick={() => remove(i)}
                    aria-label={`Quitar el criterio ${i + 1}`}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_7rem]">
                <FormField id={`${id}-n${i}`} label="Nombre" error={e?.name?.message}>
                  {(a11y) => (
                    <Input {...a11y} {...form.register(`rubric.${i}.name`)} maxLength={120} placeholder="Criterio" />
                  )}
                </FormField>
                <FormField id={`${id}-d${i}`} label="Qué se espera" hint="Opcional." error={e?.description?.message}>
                  {(a11y) => <Input {...a11y} {...form.register(`rubric.${i}.description`)} maxLength={500} />}
                </FormField>
                <FormField id={`${id}-m${i}`} label="Máximo" error={e?.max?.message}>
                  {(a11y) => (
                    <Input
                      {...a11y}
                      {...form.register(`rubric.${i}.max`, { valueAsNumber: true })}
                      type="number"
                      inputMode="decimal"
                      min={0.5}
                      max={1000}
                      step="any"
                    />
                  )}
                </FormField>
              </div>
            </li>
          );
        })}
      </ol>
      {errors.rubric?.message && (
        <p className="text-xs font-semibold text-destructive-strong">{errors.rubric.message}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => append({ criterionId: "", name: "", description: "", max: 10 })}
          disabled={fields.length >= MAX_CRITERIA}
        >
          <Plus aria-hidden="true" /> Agregar criterio
        </Button>
        <p className="text-sm" aria-live="polite">
          Puntaje máximo de la actividad: <b className="tabular-nums">{formatPoints(total)}</b>
        </p>
      </div>
      {errors.maxPoints?.message && (
        <p className="text-xs font-semibold text-destructive-strong">{errors.maxPoints.message}</p>
      )}
      {hasGrades ? (
        <Notice tone="warning">
          Esta actividad ya tiene calificaciones. Las notas se recalcularán; si agregas un criterio, las notas vuelven a
          borrador para que lo califiques.
        </Notice>
      ) : (
        <p className="text-xs text-muted-foreground">
          El alumno consulta la rúbrica (criterios, descripción y puntaje) antes de entregar.
        </p>
      )}

      {/* Los diálogos van fuera del formulario de la actividad: un <form> anidado o un botón sin type lo enviarían. */}
      {createPortal(
        <>
          <ConfirmDialog
            open={pending !== null}
            onClose={() => setPending(null)}
            title="Aplicar plantilla"
            confirmLabel="Reemplazar criterios"
            destructive={hasGrades}
            onConfirm={() => pending && apply(pending)}
          >
            <p>
              ¿Reemplazar los criterios actuales por la plantilla <b>{pending?.name}</b>?
            </p>
            {hasGrades && (
              <p>Los criterios calificados se quitarán y las notas volverán a borrador para que las revises.</p>
            )}
          </ConfirmDialog>
          {saveOpen && (
            <SaveTemplateDialog
              open
              onClose={() => setSaveOpen(false)}
              criteria={values}
              defaultName={title.trim() || "Mi rúbrica"}
            />
          )}
        </>,
        document.body,
      )}
    </div>
  );
}
