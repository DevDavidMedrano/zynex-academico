import { zodResolver } from "@hookform/resolvers/zod";
import type { Assignment, Grade, GradeBody } from "@zynex/contracts";
import { AlertTriangle, CheckCircle2, FileEdit, Loader2, Save, Send } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";
import { RadioChoices } from "@/features/coursework/components/choice-group";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useGradeLookup, useSaveGrade } from "../api/grading-api";
import { formatPoints, QUALITATIVE_LABELS, QUALITATIVE_LEVELS, useGradeFormat } from "../lib/format";
import {
  type GradeFormValues,
  initialGradeValues,
  makeGradeFormSchema,
  rubricLiveTotal,
} from "../schemas/grade-form.schema";

type PanelAssignment = Pick<
  Assignment,
  "id" | "title" | "evaluation" | "maxPoints" | "rubric" | "latePolicy" | "latePenaltyPct"
>;

/** Estado de una nota con texto e icono (nunca solo color). */
export function GradeStatusBadge({ grade }: { grade: Pick<Grade, "published" | "needsReview"> }) {
  if (grade.needsReview) {
    return (
      <Badge tone="pending">
        <AlertTriangle className="size-3" aria-hidden="true" /> Requiere revisión por cambio de rúbrica
      </Badge>
    );
  }
  return grade.published ? (
    <Badge tone="success">
      <CheckCircle2 className="size-3" aria-hidden="true" /> Publicada
    </Badge>
  ) : (
    <Badge>
      <FileEdit className="size-3" aria-hidden="true" /> Borrador
    </Badge>
  );
}

function GradeForm({
  assignment,
  studentId,
  grade,
  latestVersion,
  onPublished,
}: {
  assignment: PanelAssignment;
  studentId: string;
  grade: Grade | null;
  latestVersion: { number: number; late: boolean } | null;
  onPublished?: (grade: Grade) => void;
}) {
  const id = useId();
  const fmt = useGradeFormat();
  const save = useSaveGrade();
  const [action, setAction] = useState<"draft" | "publish" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const schema = useMemo(() => makeGradeFormSchema(assignment, studentId), [assignment, studentId]);
  const form = useForm<GradeFormValues, unknown, Omit<GradeBody, "publish">>({
    resolver: zodResolver(schema),
    defaultValues: initialGradeValues(assignment, grade),
  });
  const { errors } = form.formState;
  const rubricValues = useWatch({ control: form.control, name: "rubric" });
  const criteria = assignment.rubric ?? [];
  const live = assignment.evaluation === "rubric" ? rubricLiveTotal(assignment, rubricValues) : null;
  const penalizes = assignment.latePolicy === "penalize" && latestVersion?.late === true;
  const stale = grade?.gradedVersion != null && latestVersion !== null && latestVersion.number > grade.gradedVersion;

  const submit = (publish: boolean) =>
    form.handleSubmit((body) => {
      if (save.isPending) return;
      setAction(publish ? "publish" : "draft");
      setDone(null);
      save.mutate(
        { ...body, publish },
        {
          onSuccess: (saved) => {
            // Quien usa el panel puede encargarse del aviso al publicar (por ejemplo, al pasar a la siguiente entrega).
            if (publish && onPublished) return onPublished(saved);
            setDone(
              publish
                ? `Nota publicada: ${fmt.withScale(saved.value)}. El alumno ya puede verla.`
                : `Nota guardada en borrador: ${fmt.withScale(saved.value)}. El alumno todavía no la ve.`,
            );
          },
          onSettled: () => setAction(null),
        },
      );
    })();

  const scoreHint = (base10: number) => (fmt.scale ? `Equivale a ${fmt.format((base10 * fmt.scale) / 10)}` : undefined);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit(true);
      }}
      className="grid min-w-0 gap-4"
    >
      {grade?.needsReview && (
        <Notice tone="warning" title="Revisa esta nota">
          La rúbrica cambió después de calificar: completa los criterios nuevos y vuelve a guardar o publicar.
        </Notice>
      )}
      {stale && (
        <Notice tone="warning">
          La nota guardada corresponde a la versión {grade?.gradedVersion}; el alumno envió la versión{" "}
          {latestVersion?.number}. Califica la versión más reciente.
        </Notice>
      )}

      {assignment.evaluation === "rubric" ? (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-1 text-sm font-bold">Rúbrica de evaluación</legend>
          {criteria.map((c, i) => (
            <FormField
              key={c.id}
              id={`${id}-c${i}`}
              label={
                <>
                  {c.name}
                  <span className="sr-only"> (máximo {formatPoints(c.max)} puntos)</span>
                </>
              }
              hint={c.description || undefined}
              error={errors.rubric?.[i]?.message}
            >
              {(a11y) => (
                <div className="flex items-center gap-2">
                  <Input
                    {...a11y}
                    {...form.register(`rubric.${i}`)}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={c.max}
                    step={0.5}
                    className="w-28"
                  />
                  <span className="text-sm text-muted-foreground" aria-hidden="true">
                    / {formatPoints(c.max)}
                  </span>
                </div>
              )}
            </FormField>
          ))}
          <p
            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-success-soft px-3 py-2 text-sm"
            aria-live="polite"
          >
            <b>Total</b>
            <b className="tabular-nums">
              {formatPoints(live?.sum ?? 0)} / {formatPoints(assignment.maxPoints)}
              {live && live.missing > 0 && (
                <span className="font-normal">
                  {" "}
                  · {live.missing === 1 ? "falta 1 criterio" : `faltan ${live.missing} criterios`}
                </span>
              )}
            </b>
          </p>
        </fieldset>
      ) : assignment.evaluation === "qualitative" ? (
        <div className="grid gap-1.5">
          <Controller
            control={form.control}
            name="qualitativeLevel"
            render={({ field }) => (
              <RadioChoices
                legend="Nivel de logro"
                name={`${id}-level`}
                value={field.value}
                onChange={field.onChange}
                choices={QUALITATIVE_LEVELS.map((l) => ({ value: l.value, label: l.label, hint: scoreHint(l.base10) }))}
              />
            )}
          />
          {errors.qualitativeLevel && (
            <p className="text-xs font-semibold text-destructive-strong">{errors.qualitativeLevel.message}</p>
          )}
        </div>
      ) : (
        <FormField
          id={`${id}-points`}
          label={`Puntos obtenidos (0 a ${formatPoints(assignment.maxPoints)})`}
          hint={fmt.scale ? `Se convierte a la escala de la escuela (0–${fmt.scale}) al guardar.` : undefined}
          error={errors.points?.message}
        >
          {(a11y) => (
            <Input
              {...a11y}
              {...form.register("points")}
              type="number"
              inputMode="decimal"
              min={0}
              max={assignment.maxPoints}
              step={0.1}
              className="sm:max-w-40"
            />
          )}
        </FormField>
      )}

      {!latestVersion && assignment.evaluation !== "qualitative" && (
        <p className="text-xs text-muted-foreground">
          Registrar 0 es distinto de «no entregó»: el 0 es explícito y cuenta en el promedio.
        </p>
      )}
      {penalizes && (
        <Notice tone="warning">Se aplicará {assignment.latePenaltyPct} % de penalización por entrega tardía.</Notice>
      )}

      <FormField
        id={`${id}-feedback`}
        label="Retroalimentación"
        hint="La ve el alumno cuando publicas la nota."
        error={errors.feedback?.message}
      >
        {(a11y) => <Textarea {...a11y} {...form.register("feedback")} rows={3} maxLength={5000} />}
      </FormField>
      <FormField
        id={`${id}-private`}
        label="Observación privada"
        hint="Solo la ves tú; el alumno nunca la ve."
        error={errors.privateNote?.message}
      >
        {(a11y) => <Textarea {...a11y} {...form.register("privateNote")} rows={2} maxLength={5000} />}
      </FormField>

      {grade && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Nota guardada:</span>
          <b className="tabular-nums">{fmt.withScale(grade.value)}</b>
          {grade.qualitativeLevel && <span>· {QUALITATIVE_LABELS[grade.qualitativeLevel]}</span>}
          {grade.penaltyPct > 0 && (
            <span className="text-muted-foreground">· incluye {grade.penaltyPct} % de penalización</span>
          )}
          <GradeStatusBadge grade={grade} />
        </p>
      )}

      <div aria-live="polite" className="empty:-mt-4">
        {done && !save.isPending && <Notice tone="success">{done}</Notice>}
      </div>
      {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={save.isPending} onClick={() => void submit(false)}>
          {action === "draft" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          Guardar borrador
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {action === "publish" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
          Publicar nota
        </Button>
      </div>
    </form>
  );
}

/**
 * Panel para calificar a un alumno en una actividad (beta app.js:1131-1176): numérica, cualitativa o rúbrica.
 * `latestVersion = null` es un registro manual (presencial o cero explícito).
 */
export function GradePanel({
  assignment,
  studentId,
  latestVersion,
  onPublished,
  className,
}: {
  assignment: PanelAssignment;
  studentId: string;
  latestVersion: { number: number; late: boolean } | null;
  onPublished?: (grade: Grade) => void;
  className?: string;
}) {
  const lookup = useGradeLookup(assignment.id, studentId);
  if (assignment.evaluation === "quiz") {
    return <Notice>Los exámenes en línea se califican en la siguiente fase.</Notice>;
  }
  if (assignment.evaluation === "rubric" && !assignment.rubric?.length) {
    return <Notice tone="warning">La actividad no tiene criterios de rúbrica. Edítala para agregarlos.</Notice>;
  }
  return (
    <div className={cn("min-w-0", className)}>
      {lookup.isPending ? (
        <LoadingState label="Cargando la nota…" className="py-6" />
      ) : lookup.isError ? (
        <ErrorState error={lookup.error} onRetry={() => void lookup.refetch()} />
      ) : (
        <GradeForm
          // Se vuelve a montar al cambiar de alumno o de actividad (anterior / siguiente).
          key={`${assignment.id}|${studentId}|${assignment.rubric?.map((c) => c.id).join(",") ?? ""}`}
          assignment={assignment}
          studentId={studentId}
          grade={lookup.data.grade}
          latestVersion={latestVersion}
          onPublished={onPublished}
        />
      )}
    </div>
  );
}
