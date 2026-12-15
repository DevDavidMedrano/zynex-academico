import { zodResolver } from "@hookform/resolvers/zod";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import type { Course, InstitutionSettings, TeacherExam, Term } from "@zynex/contracts";
import { Loader2, Lock, Save } from "lucide-react";
import { useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RecipientsPicker, Section } from "@/features/coursework/components/assignment-form";
import { RadioChoices } from "@/features/coursework/components/choice-group";
import { KIND_LABELS } from "@/features/coursework/lib/labels";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { useExamMutations } from "../api/exams-api";
import {
  type ExamFormOutput,
  type ExamFormValues,
  initialExamValues,
  makeExamFormSchema,
} from "../schemas/exam-form.schema";
import { QuestionsEditor } from "./questions-editor";

/** En exámenes la política de tardías se nombra como en la beta («Cerrar examen» = bloquear). */
const EXAM_LATE_LABELS = {
  block: "Cerrar examen",
  allow: "Permitir (se marca tardío)",
  penalize: "Penalizar",
} as const;

/** Creador y editor de exámenes en línea (beta app.js:1953-2017 y 2071-2147). Fechas en la zona de la escuela. */
export function ExamForm({
  institution,
  courses,
  terms,
  existing,
  defaultCourseId,
}: {
  institution: InstitutionSettings;
  courses: Course[];
  terms: Term[];
  existing?: TeacherExam;
  defaultCourseId?: string;
}) {
  const t = useTerminology();
  const navigate = useNavigate();
  const { save } = useExamMutations();
  const tz = institution.timezone;
  const locked = existing?.locked ?? false;
  const schema = useMemo(
    () => makeExamFormSchema(tz, existing?.assignment.dueAt ?? null),
    [tz, existing?.assignment.dueAt],
  );
  const defaults = useMemo(
    () =>
      initialExamValues(
        tz,
        {
          courseId: courses.some((c) => c.id === defaultCourseId) ? (defaultCourseId ?? "") : (courses[0]?.id ?? ""),
          termId: institution.currentTermId ?? terms[0]?.id ?? "",
        },
        existing,
      ),
    [tz, courses, defaultCourseId, institution.currentTermId, terms, existing],
  );
  const form = useForm<ExamFormValues, unknown, ExamFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const { errors, isDirty } = form.formState;
  const publication = form.watch("publication");
  const latePolicy = form.watch("latePolicy");
  const recipientsMode = form.watch("recipientsMode");
  const courseId = form.watch("courseId");
  const grading = form.watch("grading");
  const showAnswers = form.watch("showAnswers");
  const closesAt = form.watch("closesAt");
  // El servidor solo revela respuestas cuando el examen cerró para todos (cierre definitivo o tardías bloqueadas).
  const answersNeverShown = showAnswers === "after_due" && latePolicy !== "block" && !closesAt;

  // Aviso al salir con cambios sin guardar (no al guardar con éxito ni al cancelar a propósito).
  useBlocker({
    shouldBlockFn: ({ next }) => {
      if (!form.formState.isDirty || save.isSuccess) return false;
      if (next.pathname.startsWith("/examenes") && save.isPending) return false;
      return !window.confirm("Tienes cambios sin guardar en el examen. ¿Salir de todos modos?");
    },
    enableBeforeUnload: () => form.formState.isDirty && !save.isSuccess,
  });

  const onSubmit = form.handleSubmit((body) => {
    if (save.isPending) return;
    save.mutate(
      { id: existing?.assignment.id, body },
      {
        onSuccess: (saved) =>
          void navigate({ to: "/examenes/$examId/resultados", params: { examId: saved.assignment.id } }),
      },
    );
  });

  const num = { valueAsNumber: true } as const;

  return (
    <form onSubmit={onSubmit} noValidate className="grid min-w-0 gap-5">
      <Section title="Datos del examen">
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField id="e-course" label="Clase" error={errors.courseId?.message}>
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
          <FormField
            id="e-kind"
            label="Cuenta como"
            hint="Categoría para la calificación final."
            error={errors.kind?.message}
          >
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
          <FormField id="e-term" label={t.term} error={errors.termId?.message}>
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
        <FormField id="e-title" label="Título" error={errors.title?.message}>
          {(a11y) => (
            <Input {...a11y} {...form.register("title")} maxLength={160} placeholder="Ej. Examen de fracciones" />
          )}
        </FormField>
        <FormField
          id="e-instructions"
          label="Instrucciones"
          hint="Opcional. El alumno las ve antes de comenzar."
          error={errors.instructions?.message}
        >
          {(a11y) => <Textarea {...a11y} {...form.register("instructions")} rows={4} maxLength={10_000} />}
        </FormField>
      </Section>

      <Section title="Destinatarios">
        <Controller
          control={form.control}
          name="recipientsMode"
          render={({ field }) => (
            <RadioChoices
              legend="¿Quién presenta el examen?"
              name="recipients"
              value={field.value}
              onChange={field.onChange}
              choices={[
                { value: "group", label: `Todo ${t.groupLower === "sección" ? "la" : "el"} ${t.groupLower}` },
                { value: "students", label: "Alumnos específicos" },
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
                { value: "draft", label: "Borrador", hint: "Los alumnos no lo ven" },
              ]}
            />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {publication === "scheduled" && (
            <FormField id="e-publish-at" label="Publicar el" error={errors.publishAt?.message}>
              {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("publishAt")} />}
            </FormField>
          )}
          <FormField id="e-available" label="Disponible desde" error={errors.availableFrom?.message}>
            {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("availableFrom")} />}
          </FormField>
          <FormField id="e-due" label="Fecha y hora límite (obligatoria)" error={errors.dueAt?.message}>
            {(a11y) => <Input {...a11y} type="datetime-local" required {...form.register("dueAt")} />}
          </FormField>
          <FormField
            id="e-closes"
            label="Cierre definitivo"
            hint="Opcional. Después de esta fecha nadie puede comenzar, ni siquiera tarde."
            error={errors.closesAt?.message}
          >
            {(a11y) => <Input {...a11y} type="datetime-local" {...form.register("closesAt")} />}
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="e-attempts"
            label="Intentos permitidos"
            hint="Cuenta la nota más alta."
            error={errors.maxAttempts?.message}
          >
            {(a11y) => (
              <Select {...a11y} {...form.register("maxAttempts", num)}>
                <option value={1}>1</option>
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={0}>Ilimitados</option>
              </Select>
            )}
          </FormField>
          <FormField
            id="e-late"
            label="Después de la fecha límite"
            hint="Un intento es tardío si comienza después de la fecha límite."
            error={errors.latePolicy?.message}
          >
            {(a11y) => (
              <Select {...a11y} {...form.register("latePolicy")}>
                {Object.entries(EXAM_LATE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          {latePolicy === "penalize" && (
            <FormField id="e-penalty" label="Penalización (%)" error={errors.latePenaltyPct?.message}>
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

      <Section
        title="Configuración"
        description={locked ? undefined : "Cómo se presenta, se califica y se publica la nota."}
      >
        {locked ? (
          <Notice tone="warning" title="Configuración bloqueada">
            El examen ya tiene intentos: la configuración y las preguntas no se pueden cambiar para no alterar los
            resultados. Puedes ajustar los datos, las fechas y los destinatarios.
          </Notice>
        ) : null}
        <fieldset disabled={locked} className="grid min-w-0 gap-4 disabled:opacity-80">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="e-duration"
              label="Tiempo para resolver (minutos)"
              hint="0 = sin límite. El reloj corre en el servidor; al terminar, el examen se envía solo."
              error={errors.durationMinutes?.message}
            >
              {(a11y) => (
                <Input
                  {...a11y}
                  type="number"
                  min={0}
                  max={300}
                  step={1}
                  inputMode="numeric"
                  {...form.register("durationMinutes", num)}
                />
              )}
            </FormField>
            <div className="grid content-start gap-1.5">
              <span className="text-sm font-semibold">Orden</span>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-foreground" {...form.register("shuffle")} />
                Mezclar el orden de preguntas y opciones para cada alumno
              </label>
            </div>
          </div>
          <Controller
            control={form.control}
            name="grading"
            render={({ field }) => (
              <RadioChoices
                legend="Calificación"
                name="grading"
                value={field.value}
                onChange={field.onChange}
                choices={[
                  { value: "automatic", label: "Automática" },
                  { value: "manual", label: "Manual" },
                ]}
              />
            )}
          />
          <p className="-mt-2 text-xs text-muted-foreground">
            {grading === "automatic"
              ? "Las de opción se califican solas al enviar; las abiertas con palabras clave también. Las abiertas sin palabras clave quedan para que las revises."
              : "El sistema propone el puntaje de las de opción; tú revisas todo y publicas la nota."}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="publish"
              render={({ field }) => (
                <RadioChoices
                  legend="Publicar la nota automática"
                  name="publish"
                  value={field.value}
                  onChange={field.onChange}
                  choices={[
                    { value: "on_grade", label: "Al calificar", hint: "El alumno la ve al enviar" },
                    { value: "batch", label: "En lote", hint: "Tú la publicas después" },
                  ]}
                />
              )}
            />
            <Controller
              control={form.control}
              name="showAnswers"
              render={({ field }) => (
                <RadioChoices
                  legend="Respuestas correctas"
                  name="showAnswers"
                  value={field.value}
                  onChange={field.onChange}
                  choices={[
                    {
                      value: "after_due",
                      label: "Mostrarlas",
                      hint: "Con la nota publicada y el examen cerrado para todos",
                    },
                    { value: "never", label: "No mostrarlas" },
                  ]}
                />
              )}
            />
          </div>
          {answersNeverShown && (
            <Notice tone="warning">
              Con entregas tardías y sin cierre definitivo, las respuestas correctas nunca se mostrarán. Elige «Cerrar
              examen» o indica un cierre definitivo.
            </Notice>
          )}
        </fieldset>
      </Section>

      <Section title="Preguntas">
        <QuestionsEditor form={form} locked={locked} />
      </Section>

      {Object.keys(errors).length > 0 && !save.isError && (
        <Notice tone="error">Revisa los campos marcados antes de guardar.</Notice>
      )}
      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 md:mx-0 md:rounded-md md:border">
        {locked && (
          <span className="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3.5" aria-hidden="true" /> Preguntas bloqueadas
          </span>
        )}
        {isDirty && !save.isPending && (
          <span className="text-xs text-muted-foreground" aria-live="polite">
            Cambios sin guardar
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={save.isPending}
          onClick={() => {
            form.reset(defaults);
            void navigate({ to: "/examenes" });
          }}
        >
          Cancelar
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {existing ? "Guardar cambios" : "Guardar examen"}
        </Button>
      </div>
    </form>
  );
}
