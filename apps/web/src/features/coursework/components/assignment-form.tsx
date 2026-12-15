import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import type { Assignment, Course, InstitutionSettings, Term } from "@zynex/contracts";
import { Loader2, Save } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { useCourse } from "@/features/academic/api/academic-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { useAssignmentMutations } from "../api/coursework-api";
import { KIND_LABELS, LATE_POLICY_LABELS, MODE_LABELS } from "../lib/labels";
import {
  type AssignmentFormOutput,
  type AssignmentFormValues,
  initialAssignmentValues,
  makeAssignmentFormSchema,
} from "../schemas/assignment-form.schema";
import { CheckboxChoices, RadioChoices } from "./choice-group";
import { FileUploader } from "./file-uploader";
import { LinksEditor } from "./links-editor";
import { RubricEditor } from "./rubric-editor";

/** Máximo de archivos de apoyo por actividad (contrato `AssignmentBodySchema.fileIds`). */
const MAX_RESOURCE_FILES = 10;
const MAX_RESOURCE_LINKS = 20;

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="grid min-w-0 gap-4">
      <div>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </div>
      {children}
    </Card>
  );
}

export function RecipientsPicker({
  courseId,
  value,
  onChange,
  error,
}: {
  courseId: string;
  value: string[];
  onChange: (ids: string[]) => void;
  error?: string;
}) {
  const course = useCourse(courseId);
  if (!courseId) return <p className="text-sm text-muted-foreground">Elige primero la clase.</p>;
  if (course.isPending) return <LoadingState label="Cargando alumnos…" className="py-4" />;
  if (course.isError) return <Notice tone="error">{errorMessage(course.error)}</Notice>;
  const students = course.data.students.filter((s) => s.active);
  if (students.length === 0) return <Notice tone="warning">La clase no tiene alumnos inscritos.</Notice>;
  const allChecked = value.length === students.length;
  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={error ? "recipients-error" : undefined}>
      <legend className="mb-1.5 text-sm font-semibold">
        Alumnos destinatarios ({value.length} de {students.length})
      </legend>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          className="size-4 accent-foreground"
          checked={allChecked}
          onChange={(e) => onChange(e.target.checked ? students.map((s) => s.id) : [])}
        />
        Seleccionar todos
      </label>
      <ul className="grid max-h-72 gap-1 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
        {students.map((s) => (
          <li key={s.id}>
            <label className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
              <input
                type="checkbox"
                className="size-4 shrink-0 accent-foreground"
                checked={value.includes(s.id)}
                onChange={(e) => onChange(e.target.checked ? [...value, s.id] : value.filter((id) => id !== s.id))}
              />
              <span className="min-w-0">
                <span className="block truncate">{s.fullName}</span>
                <span className="block font-mono text-xs text-muted-foreground">{s.username}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && (
        <p id="recipients-error" className="text-xs font-semibold text-destructive-strong">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Creador y editor de actividades (beta app.js:1689-1761). Las fechas se capturan en la zona de la institución. */
export function AssignmentForm({
  institution,
  courses,
  terms,
  existing,
  defaultCourseId,
  hasGrades = false,
}: {
  institution: InstitutionSettings;
  courses: Course[];
  terms: Term[];
  existing?: Assignment;
  defaultCourseId?: string;
  /** La actividad ya tiene notas: no se cambia el tipo de evaluación ni los puntos (la rúbrica sí). */
  hasGrades?: boolean;
}) {
  const t = useTerminology();
  const navigate = useNavigate();
  const { save } = useAssignmentMutations();
  const [uploading, setUploading] = useState(false);
  const tz = institution.timezone;
  const schema = useMemo(() => makeAssignmentFormSchema(tz, existing?.dueAt ?? null), [tz, existing?.dueAt]);
  const defaults = useMemo(
    () =>
      initialAssignmentValues(
        tz,
        {
          courseId: courses.some((c) => c.id === defaultCourseId) ? (defaultCourseId ?? "") : (courses[0]?.id ?? ""),
          termId: institution.currentTermId ?? terms[0]?.id ?? "",
          maxPoints: institution.gradeScale,
        },
        existing,
      ),
    [tz, courses, defaultCourseId, institution.currentTermId, institution.gradeScale, terms, existing],
  );
  const form = useForm<AssignmentFormValues, unknown, AssignmentFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const { errors } = form.formState;
  const publication = form.watch("publication");
  const latePolicy = form.watch("latePolicy");
  const evaluation = form.watch("evaluation");
  const recipientsMode = form.watch("recipientsMode");
  const courseId = form.watch("courseId");
  const modes = form.watch("submissionModes");
  const inPersonOnly = modes.length === 1 && modes[0] === "in_person";
  const busy = save.isPending || uploading;

  const onSubmit = form.handleSubmit((body) => {
    if (busy) return;
    save.mutate(
      { id: existing?.id, body },
      {
        onSuccess: (saved) => void navigate({ to: "/actividades/$assignmentId", params: { assignmentId: saved.id } }),
      },
    );
  });

  const num = { valueAsNumber: true } as const;
  const linkErrors = Array.isArray(errors.links) ? "Revisa los enlaces: alguno no es válido." : errors.links?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="grid min-w-0 gap-5">
      <Section title="Datos generales">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="a-course" label="Clase" error={errors.courseId?.message}>
            {(a11y) => (
              <Select
                {...a11y}
                {...form.register("courseId", { onChange: () => form.setValue("studentIds", []) })}
                disabled={Boolean(existing)}
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject.name} · {t.group} {c.group.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField id="a-kind" label="Tipo" error={errors.kind?.message}>
            {(a11y) => (
              <Select {...a11y} {...form.register("kind")}>
                {Object.entries(KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField id="a-term" label={t.term} error={errors.termId?.message}>
            {(a11y) => (
              <Select {...a11y} {...form.register("termId")}>
                {terms.length === 0 && <option value="">Sin {t.terms.toLowerCase()}</option>}
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.name}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <FormField id="a-title" label="Título" error={errors.title?.message}>
          {(a11y) => (
            <Input {...a11y} {...form.register("title")} maxLength={160} placeholder="Ej. Investigación de geometría" />
          )}
        </FormField>
        <FormField id="a-instructions" label="Instrucciones" hint="Opcional." error={errors.instructions?.message}>
          {(a11y) => <Textarea {...a11y} {...form.register("instructions")} rows={5} maxLength={10_000} />}
        </FormField>
      </Section>

      <Section title="Destinatarios">
        <Controller
          control={form.control}
          name="recipientsMode"
          render={({ field }) => (
            <RadioChoices
              legend="¿Quién debe entregar?"
              name="recipients"
              value={field.value}
              onChange={field.onChange}
              choices={[
                { value: "group", label: `Todo ${t.groupLower === "sección" ? "la" : "el"} ${t.groupLower}` },
                { value: "students", label: "Alumnos específicos" },
                { value: "teams", label: "Equipos", disabled: true, hint: "Próximamente" },
              ]}
            />
          )}
        />
        {recipientsMode === "students" && (
          <Controller
            control={form.control}
            name="studentIds"
            render={({ field }) => (
              <RecipientsPicker
                courseId={courseId}
                value={field.value}
                onChange={field.onChange}
                error={errors.studentIds?.message}
              />
            )}
          />
        )}
      </Section>

      <Section
        title="Publicación y fechas"
        description={`Las fechas y horas son de la zona horaria de la escuela (${tz}).`}
      >
        <Controller
          control={form.control}
          name="publication"
          render={({ field }) => (
            <RadioChoices
              legend="Publicación"
              name="publication"
              value={field.value}
              onChange={field.onChange}
              choices={[
                { value: "published", label: "Publicar ahora" },
                { value: "scheduled", label: "Programar" },
                { value: "draft", label: "Borrador", hint: "Los alumnos no la ven" },
              ]}
            />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {publication === "scheduled" && (
            <FormField id="a-publish-at" label="Publicar el" error={errors.publishAt?.message}>
              {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("publishAt")} />}
            </FormField>
          )}
          <FormField id="a-available" label="Disponible desde" error={errors.availableFrom?.message}>
            {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("availableFrom")} />}
          </FormField>
          <FormField id="a-due" label="Fecha y hora límite (obligatoria)" error={errors.dueAt?.message}>
            {(a11y) => <Input {...a11y} type="datetime-local" required {...form.register("dueAt")} />}
          </FormField>
          <FormField
            id="a-closes"
            label="Cierre definitivo"
            hint="Opcional. Después de esta fecha no se aceptan entregas tardías."
            error={errors.closesAt?.message}
          >
            {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("closesAt")} />}
          </FormField>
        </div>
      </Section>

      <Section title="Entrega">
        <Controller
          control={form.control}
          name="submissionModes"
          render={({ field }) => (
            <CheckboxChoices
              legend="Formas de entrega"
              value={field.value}
              onChange={field.onChange}
              errorId="modes-error"
              error={errors.submissionModes?.message}
              choices={[
                { value: "files", label: MODE_LABELS.files },
                { value: "text", label: MODE_LABELS.text },
                { value: "links", label: MODE_LABELS.links },
                { value: "in_person", label: MODE_LABELS.in_person },
              ]}
            />
          )}
        />
        {inPersonOnly && <Notice>Actividad presencial: los alumnos no entregan en línea; se evalúa en clase.</Notice>}
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="a-attempts" label="Intentos permitidos" error={errors.maxAttempts?.message}>
            {(a11y) => (
              <Select {...a11y} {...form.register("maxAttempts", num)}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={0}>Ilimitados</option>
              </Select>
            )}
          </FormField>
          <FormField id="a-late" label="Entregas tardías" error={errors.latePolicy?.message}>
            {(a11y) => (
              <Select {...a11y} {...form.register("latePolicy")}>
                {Object.entries(LATE_POLICY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {latePolicy === "penalize" && (
            <FormField
              id="a-penalty"
              label="Penalización (%)"
              hint="Se aplica al calificar."
              error={errors.latePenaltyPct?.message}
            >
              {(a11y) => (
                <Input
                  {...a11y}
                  type="number"
                  min={1}
                  max={100}
                  inputMode="numeric"
                  {...form.register("latePenaltyPct", num)}
                />
              )}
            </FormField>
          )}
        </div>
      </Section>

      <Section title="Evaluación">
        <Controller
          control={form.control}
          name="evaluation"
          render={({ field }) => (
            <RadioChoices
              legend="Tipo de evaluación"
              name="evaluation"
              value={field.value}
              onChange={field.onChange}
              choices={[
                { value: "numeric", label: "Numérica", disabled: hasGrades && field.value !== "numeric" },
                {
                  value: "qualitative",
                  label: "Cualitativa",
                  hint: "Excelente, Bueno, Suficiente, Insuficiente",
                  disabled: hasGrades && field.value !== "qualitative",
                },
                { value: "rubric", label: "Rúbrica", disabled: hasGrades && field.value !== "rubric" },
                { value: "quiz", label: "Examen en línea", disabled: true, hint: "Se crea desde «Exámenes»" },
              ]}
            />
          )}
        />
        {hasGrades && (
          <p className="text-xs text-muted-foreground">
            Ya hay calificaciones: no se puede cambiar el tipo de evaluación
            {evaluation === "rubric" ? "." : " ni los puntos."}
          </p>
        )}
        {evaluation === "numeric" && (
          <FormField
            id="a-points"
            label="Puntos máximos"
            hint={`La nota se convierte a la escala de la escuela (${t.scale}).`}
            error={errors.maxPoints?.message}
            className="sm:max-w-xs"
          >
            {(a11y) => (
              <Input
                {...a11y}
                type="number"
                min={1}
                max={1000}
                step="any"
                inputMode="decimal"
                readOnly={hasGrades}
                {...form.register("maxPoints", num)}
              />
            )}
          </FormField>
        )}
        {evaluation === "rubric" && <RubricEditor form={form} hasGrades={hasGrades} />}
      </Section>

      <Section title="Material de apoyo" description="Guías, lecturas o ejemplos para los alumnos. Opcional.">
        <Controller
          control={form.control}
          name="files"
          render={({ field }) => (
            <FileUploader
              label="Archivos"
              value={field.value}
              onChange={field.onChange}
              limits={institution}
              maxFiles={MAX_RESOURCE_FILES}
              onBusyChange={setUploading}
            />
          )}
        />
        <Controller
          control={form.control}
          name="links"
          render={({ field }) => (
            <LinksEditor
              label="Enlaces"
              value={field.value}
              onChange={field.onChange}
              make={(url, title) => ({ url, title })}
              max={MAX_RESOURCE_LINKS}
              withTitle
              error={linkErrors}
            />
          )}
        />
      </Section>

      {Object.keys(errors).length > 0 && !save.isError && (
        <Notice tone="error">Revisa los campos marcados antes de guardar.</Notice>
      )}
      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 md:mx-0 md:rounded-md md:border">
        <Button
          type="button"
          variant="outline"
          disabled={save.isPending}
          onClick={() =>
            existing
              ? void navigate({ to: "/actividades/$assignmentId", params: { assignmentId: existing.id } })
              : void navigate({ to: "/actividades" })
          }
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {uploading ? "Esperando archivos…" : existing ? "Guardar cambios" : "Guardar actividad"}
        </Button>
      </div>
    </form>
  );
}
