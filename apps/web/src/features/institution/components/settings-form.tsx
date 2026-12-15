import { zodResolver } from "@hookform/resolvers/zod";
import {
  EducationLevelSchema,
  type GradeScale,
  type InstitutionSettings,
  type Term,
  UpdateInstitutionBodySchema,
} from "@zynex/contracts";
import { AlertTriangle, Loader2, Save } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useUpdateInstitution } from "../api/institution-api";
import { EDUCATION_LEVEL_LABELS, getTerminology, scaleLabel } from "../lib/terminology";
import { FormatsInput } from "./formats-input";

type FormInput = z.input<typeof UpdateInstitutionBodySchema>;
type FormOutput = z.output<typeof UpdateInstitutionBodySchema>;

const SCALES: GradeScale[] = [10, 100];

function toFormValues(s: InstitutionSettings): FormInput {
  const { id: _id, ...rest } = s;
  return rest;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 gap-4 border-t border-border pt-5 first:border-t-0 first:pt-0 sm:grid-cols-2">
      <legend className="float-left mb-1 w-full text-base font-bold sm:col-span-2">{title}</legend>
      {children}
    </fieldset>
  );
}

export function SettingsForm({ settings, terms }: { settings: InstitutionSettings; terms: Term[] }) {
  const update = useUpdateInstitution();
  const [pending, setPending] = useState<FormOutput | null>(null);
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(UpdateInstitutionBodySchema),
    values: toFormValues(settings),
  });
  const { errors, dirtyFields } = form.formState;
  const selectedScale = form.watch("gradeScale");
  const selectedLevel = form.watch("educationLevel");
  const scaleChanged = selectedScale !== settings.gradeScale;
  const words = getTerminology({
    educationLevel: selectedLevel ?? settings.educationLevel,
    gradeScale: settings.gradeScale,
  });
  const num = { valueAsNumber: true } as const;

  const save = (body: FormOutput) => update.mutate(body, { onSuccess: () => setPending(null) });

  const onSubmit = form.handleSubmit((values) => {
    // Solo se envían los campos modificados. Si cambia la escala, el servidor convierte el mínimo y el umbral.
    const changed = Object.fromEntries(
      Object.entries(values).filter(([key]) => dirtyFields[key as keyof FormInput]),
    ) as FormOutput;
    if (scaleChanged) {
      delete changed.passingGrade;
      delete changed.riskThreshold;
    }
    if (Object.keys(changed).length === 0) {
      form.setError("root", { message: "No hay cambios por guardar." });
      return;
    }
    if (scaleChanged) setPending(changed);
    else save(changed);
  });

  const rootError = errors.root?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-6">
      <Section title="Escuela">
        <FormField id="inst-name" label="Nombre de la escuela" error={errors.name?.message} className="sm:col-span-2">
          {(a11y) => <Input {...a11y} {...form.register("name")} />}
        </FormField>
        <FormField id="inst-level" label="Nivel educativo" error={errors.educationLevel?.message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("educationLevel")}>
              {EducationLevelSchema.options.map((level) => (
                <option key={level} value={level}>
                  {EDUCATION_LEVEL_LABELS[level]}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <p className="self-end text-xs text-muted-foreground">
          Con este nivel la interfaz dice «{words.group}» y «{words.term}».
        </p>
        <FormField id="inst-cycle" label="Ciclo escolar" hint="Ej. 2026–2027" error={errors.cycleName?.message}>
          {(a11y) => <Input {...a11y} {...form.register("cycleName")} />}
        </FormField>
        <FormField id="inst-term" label={`${words.term} actual`} error={errors.currentTermId?.message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("currentTermId", { setValueAs: (v: string) => (v ? v : null) })}>
              <option value="">Sin {words.termLower} actual</option>
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField
          id="inst-tz"
          label="Zona horaria"
          hint="Las fechas límite se muestran en esta zona. Ej. America/Mexico_City"
          error={errors.timezone?.message}
        >
          {(a11y) => <Input {...a11y} {...form.register("timezone")} spellCheck={false} />}
        </FormField>
      </Section>

      <Section title="Calificaciones">
        <Controller
          control={form.control}
          name="gradeScale"
          render={({ field }) => (
            <fieldset className="grid min-w-0 gap-1.5 sm:col-span-2">
              <legend className="mb-1.5 text-sm font-semibold">Escala de calificación</legend>
              <div className="flex flex-wrap gap-2">
                {SCALES.map((scale) => (
                  <label
                    key={scale}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-semibold has-focus-visible:outline-3 has-focus-visible:outline-ring",
                      field.value === scale ? "border-foreground bg-primary-soft" : "border-border bg-card",
                    )}
                  >
                    <input
                      type="radio"
                      name={field.name}
                      value={scale}
                      checked={field.value === scale}
                      onChange={() => field.onChange(scale)}
                      onBlur={field.onBlur}
                      className="accent-foreground"
                    />
                    {scaleLabel(scale)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        />
        {scaleChanged && (
          <Notice tone="warning" title="Cambio de escala" className="sm:col-span-2">
            Al guardar, el mínimo aprobatorio y el umbral de seguimiento se convertirán automáticamente de la escala{" "}
            {scaleLabel(settings.gradeScale)} a la escala {scaleLabel(selectedScale ?? settings.gradeScale)}. Las
            calificaciones guardadas no pierden precisión. Podrás ajustar los valores después.
          </Notice>
        )}
        <FormField
          id="inst-passing"
          label={`Calificación mínima aprobatoria (${scaleLabel(settings.gradeScale)})`}
          error={errors.passingGrade?.message}
        >
          {(a11y) => (
            <Input
              {...a11y}
              {...form.register("passingGrade", num)}
              type="number"
              step="any"
              min={0}
              disabled={scaleChanged}
            />
          )}
        </FormField>
        <FormField
          id="inst-risk"
          label={`Umbral de seguimiento (${scaleLabel(settings.gradeScale)})`}
          hint="Por debajo de este promedio el alumno aparece en seguimiento."
          error={errors.riskThreshold?.message}
        >
          {(a11y) => (
            <Input
              {...a11y}
              {...form.register("riskThreshold", num)}
              type="number"
              step="any"
              min={0}
              disabled={scaleChanged}
            />
          )}
        </FormField>
        <FormField id="inst-decimals" label="Decimales al mostrar calificaciones" error={errors.decimals?.message}>
          {(a11y) => (
            <Select {...a11y} {...form.register("decimals", num)}>
              <option value={0}>Sin decimales</option>
              <option value={1}>1 decimal</option>
              <option value={2}>2 decimales</option>
            </Select>
          )}
        </FormField>
        <FormField id="inst-attendance" label="Asistencia mínima (%)" error={errors.attendanceThreshold?.message}>
          {(a11y) => <Input {...a11y} {...form.register("attendanceThreshold", num)} type="number" min={0} max={100} />}
        </FormField>
      </Section>

      <Section title="Archivos de las entregas">
        <FormField id="inst-mb" label="Tamaño máximo por archivo (MB)" error={errors.maxFileMb?.message}>
          {(a11y) => <Input {...a11y} {...form.register("maxFileMb", num)} type="number" min={1} max={100} />}
        </FormField>
        <FormField id="inst-files" label="Archivos por entrega" error={errors.maxFilesPerSubmission?.message}>
          {(a11y) => (
            <Input {...a11y} {...form.register("maxFilesPerSubmission", num)} type="number" min={1} max={20} />
          )}
        </FormField>
        <Controller
          control={form.control}
          name="allowedFormats"
          render={({ field, fieldState }) => (
            <FormField
              id="inst-formats"
              label="Formatos permitidos"
              hint="Escribe la extensión y pulsa Intro. Puedes pegar varias separadas por comas."
              error={fieldState.error?.message ?? errors.allowedFormats?.root?.message}
              className="sm:col-span-2"
            >
              {(a11y) => (
                <FormatsInput
                  id={a11y.id}
                  describedBy={a11y["aria-describedby"]}
                  invalid={a11y["aria-invalid"]}
                  value={field.value ?? []}
                  onChange={field.onChange}
                />
              )}
            </FormField>
          )}
        />
      </Section>

      {rootError && <Notice tone="error">{rootError}</Notice>}
      {update.isError && <Notice tone="error">{errorMessage(update.error)}</Notice>}
      {update.isSuccess && !form.formState.isDirty && <Notice tone="success">Configuración guardada.</Notice>}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          Guardar configuración
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={update.isPending || !form.formState.isDirty}
          onClick={() => form.reset()}
        >
          Descartar cambios
        </Button>
      </div>

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => pending && save(pending)}
        title="¿Cambiar la escala de calificación?"
        confirmLabel={`Cambiar a ${scaleLabel(selectedScale ?? settings.gradeScale)}`}
        pending={update.isPending}
        error={update.error}
      >
        <p className="flex gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-pending-strong" aria-hidden="true" />
          La escala pasará de {scaleLabel(settings.gradeScale)} a {scaleLabel(selectedScale ?? settings.gradeScale)}. El
          mínimo aprobatorio y el umbral de seguimiento se convertirán automáticamente.
        </p>
      </ConfirmDialog>
    </form>
  );
}
