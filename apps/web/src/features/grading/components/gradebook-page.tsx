import { zodResolver } from "@hookform/resolvers/zod";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { type Gradebook, type Weighting, WeightingBodySchema, WeightingSchema } from "@zynex/contracts";
import { AlertTriangle, CheckCircle2, Loader2, Save, Star, Users, XCircle } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { DownloadCsvButton, PrintButton, PrintHeader } from "@/components/export/export-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { useCourses } from "@/features/academic/api/academic-api";
import { useMe } from "@/features/auth/api/auth-api";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { searchString } from "@/lib/download";
import { cn } from "@/lib/utils";
import { useGradebook, useSaveWeighting } from "../api/grading-api";
import { CATEGORY_LABELS, CATEGORY_ORDER, meanOf, useGradeFormat, WHOLE_CYCLE } from "../lib/format";
import { GradeValue } from "./grade-cell";

const routeApi = getRouteApi("/_app/calificaciones");

/** Ponderación por clase para todo el ciclo: cuatro enteros que deben sumar 100 (beta app.js:1195-1200). */
function WeightingForm({ courseId, weighting }: { courseId: string; weighting: Weighting }) {
  const save = useSaveWeighting(courseId);
  const [done, setDone] = useState(false);
  const [sumError, setSumError] = useState<string | null>(null);
  const form = useForm<Weighting>({ resolver: zodResolver(WeightingSchema), defaultValues: weighting });
  const values = useWatch({ control: form.control });
  const total = CATEGORY_ORDER.reduce((s, c) => s + (Number.isFinite(values[c]) ? Number(values[c]) : 0), 0);
  const ok = total === 100;
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit((body) => {
    if (save.isPending) return;
    const parsed = WeightingBodySchema.safeParse(body);
    if (!parsed.success) {
      setSumError(`Los pesos suman ${total} %; deben sumar 100 %.`);
      return;
    }
    setSumError(null);
    setDone(false);
    save.mutate(parsed.data, { onSuccess: () => setDone(true) });
  });

  return (
    <Card className="grid gap-4">
      <div>
        <CardTitle>Ponderación</CardTitle>
        <CardDescription>
          Peso de cada categoría en la calificación final de esta clase (todo el ciclo).
        </CardDescription>
      </div>
      <form onSubmit={onSubmit} noValidate className="grid gap-3">
        {CATEGORY_ORDER.map((c) => (
          <div key={c} className="grid gap-1">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`w-${c}`}>{CATEGORY_LABELS[c]}</Label>
              <span className="flex items-center gap-1.5">
                <Input
                  id={`w-${c}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  className="w-20 text-right"
                  aria-invalid={Boolean(errors[c])}
                  aria-describedby={errors[c] ? `w-${c}-error` : undefined}
                  {...form.register(c, { valueAsNumber: true, onChange: () => setDone(false) })}
                />
                <span aria-hidden="true">%</span>
              </span>
            </div>
            {errors[c] && (
              <p id={`w-${c}-error`} className="text-right text-xs font-semibold text-destructive-strong">
                Escribe un entero de 0 a 100.
              </p>
            )}
          </div>
        ))}
        <p
          className={cn(
            "flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm font-bold",
            ok ? "bg-success-soft text-success-strong" : "bg-destructive-soft text-destructive-strong",
          )}
          aria-live="polite"
        >
          <span className="flex items-center gap-1.5">
            {ok ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <XCircle className="size-4" aria-hidden="true" />
            )}
            Total
          </span>
          <span className="tabular-nums">
            {total} %{ok ? "" : ` (deben sumar 100 %)`}
          </span>
        </p>
        {sumError && <Notice tone="error">{sumError}</Notice>}
        {save.isError && <Notice tone="error">{errorMessage(save.error)}</Notice>}
        <div aria-live="polite" className="empty:-mt-3">
          {done && <Notice tone="success">Ponderación guardada. Las calificaciones finales se recalcularon.</Notice>}
        </div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          Guardar ponderación
        </Button>
      </form>
    </Card>
  );
}

function GradebookTable({ data }: { data: Gradebook }) {
  const fmt = useGradeFormat();
  const groupFinal = meanOf(data.students.map((s) => s.final));
  const averageOf = (assignmentId: string) => data.averages.find((a) => a.assignmentId === assignmentId)?.value ?? null;
  const stickyCol = "sticky left-0 z-[1] min-w-40 max-w-52 border-r border-border";

  return (
    <Table
      label={`Concentrado de ${data.course.subject} · ${data.course.group}`}
      wrapperClassName="bg-card print:overflow-visible"
      className="print:text-xs"
    >
      <thead>
        <tr>
          <Th className={cn(stickyCol, "z-[2]")}>Alumno</Th>
          {data.assignments.map((a) => (
            <Th key={a.id} className="min-w-24 text-center align-bottom">
              <Link
                to="/actividades/$assignmentId"
                params={{ assignmentId: a.id }}
                className="mx-auto block max-w-36 truncate hover:underline"
                title={a.title}
              >
                {a.title}
              </Link>
              <span className="block text-xs font-normal text-muted-foreground">{CATEGORY_LABELS[a.category]}</span>
            </Th>
          ))}
          <Th className="text-center align-bottom">Final</Th>
        </tr>
      </thead>
      <tbody>
        {data.students.map((s) => (
          <tr key={s.id}>
            <Td className={cn(stickyCol, "bg-card")}>
              <span className="block truncate font-semibold" title={s.fullName}>
                {s.fullName}
              </span>
              <span className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-xs text-muted-foreground">{s.username}</span>
                {s.atRisk && (
                  <Badge tone="danger" className="px-1.5 py-0 text-[0.7rem]">
                    <AlertTriangle className="size-3" aria-hidden="true" /> En seguimiento
                  </Badge>
                )}
              </span>
            </Td>
            {data.assignments.map((a) => {
              const cell = s.cells.find((c) => c.assignmentId === a.id);
              return (
                <Td key={a.id} className="text-center">
                  {cell ? (
                    <GradeValue value={cell.value} draft={cell.draft} mark={cell.mark} />
                  ) : (
                    <span className="text-muted-foreground">
                      <span aria-hidden="true">·</span>
                      <span className="sr-only">No es destinatario</span>
                    </span>
                  )}
                </Td>
              );
            })}
            <Td className="bg-muted/40 text-center text-base">
              <GradeValue value={s.final} />
            </Td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="bg-muted font-semibold">
          <Td className={cn(stickyCol, "bg-muted")}>Promedio del grupo</Td>
          {data.assignments.map((a) => (
            <Td key={a.id} className="text-center tabular-nums">
              {fmt.format(averageOf(a.id))}
            </Td>
          ))}
          <Td className="text-center font-bold tabular-nums">{fmt.format(groupFinal)}</Td>
        </tr>
      </tfoot>
    </Table>
  );
}

/** Concentrado de calificaciones del docente (beta app.js:1180-1218): alumno × actividad, final y ponderación. */
export function GradebookPage() {
  const t = useTerminology();
  const fmt = useGradeFormat();
  const me = useMe().data;
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/calificaciones" });
  const institution = useInstitution();
  const courses = useCourses();
  const terms = useTerms();
  const courseId = search.courseId ?? courses.data?.[0]?.id ?? "";
  const termParam = search.termId ?? institution.data?.currentTermId ?? WHOLE_CYCLE;
  const termId = termParam === WHOLE_CYCLE ? "" : termParam;
  const gradebook = useGradebook(courseId, termId);

  const setFilter = (patch: { courseId?: string; termId?: string }) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  if (courses.isPending || institution.isPending) return <LoadingState />;
  const failed = courses.isError ? courses : institution.isError ? institution : null;
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!courses.data?.length) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Calificaciones" />
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="Aún no tienes clases asignadas"
          description="La dirección de tu escuela te asigna las clases."
        />
      </div>
    );
  }

  const data = gradebook.data;
  const exportable = Boolean(data) && !gradebook.isError && Boolean(data?.students.length);
  const termName =
    termParam === WHOLE_CYCLE ? "Todo el ciclo" : (terms.data?.find((x) => x.id === termParam)?.name ?? t.term);
  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Calificaciones"
        description="Concentrado por clase y periodo con ponderaciones."
        actions={
          <>
            <PrintButton disabled={!exportable} />
            <DownloadCsvButton
              path={`/api/v1/courses/${courseId}/gradebook.csv${searchString({ termId })}`}
              fallbackName="concentrado.csv"
              disabled={!exportable}
            />
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl print:hidden">
        <div className="grid gap-1.5">
          <Label htmlFor="gb-course">Clase</Label>
          <Select id="gb-course" value={courseId} onChange={(e) => setFilter({ courseId: e.target.value })}>
            {courses.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="gb-term">{t.term}</Label>
          <Select id="gb-term" value={termParam} onChange={(e) => setFilter({ termId: e.target.value })}>
            {terms.data?.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
            <option value={WHOLE_CYCLE}>Todo el ciclo</option>
          </Select>
        </div>
      </div>

      {gradebook.isPending ? (
        <LoadingState />
      ) : gradebook.isError ? (
        <ErrorState error={gradebook.error} onRetry={() => void gradebook.refetch()} />
      ) : data ? (
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start">
          <section aria-labelledby="gb-title" className="grid min-w-0 gap-3" data-print-area>
            <PrintHeader
              title="Concentrado de calificaciones"
              details={[
                me ? `Docente: ${me.fullName}` : null,
                `Clase: ${data.course.subject} · ${t.group} ${data.course.group} · ${t.term}: ${termName}`,
                `Ponderación: ${CATEGORY_ORDER.map((c) => `${CATEGORY_LABELS[c]} ${data.weighting[c]} %`).join(" · ")}${
                  fmt.scale ? ` · Escala ${t.scale}` : ""
                }`,
              ]}
            />
            <h2 id="gb-title" className="text-lg font-bold print:hidden">
              {data.course.subject} · {t.group} {data.course.group}
            </h2>
            {data.students.length === 0 ? (
              <EmptyState
                icon={<Users className="size-6" aria-hidden="true" />}
                title="La clase no tiene alumnos inscritos"
              />
            ) : data.assignments.length === 0 ? (
              <EmptyState
                icon={<Star className="size-6" aria-hidden="true" />}
                title="Aún no hay actividades publicadas en este periodo"
                description="Las actividades aparecen aquí al publicarse."
              />
            ) : (
              <GradebookTable data={data} />
            )}
            <p className="text-xs text-muted-foreground">
              SC = sin calificar · NE = no entregó · EX = exento · — = en plazo · <i>cursiva</i> + «borrador» = nota no
              publicada · flecha abajo y rojo = por debajo del mínimo aprobatorio. Los faltantes no se convierten en
              cero; el final usa solo las categorías con notas.
            </p>
          </section>
          <div className="grid gap-4">
            <WeightingForm
              key={`${data.course.id}|${CATEGORY_ORDER.map((c) => data.weighting[c]).join(",")}`}
              courseId={data.course.id}
              weighting={data.weighting}
            />
            {fmt.scale && (
              <p className="text-xs text-muted-foreground">
                Escala {t.scale}, {fmt.decimals} {fmt.decimals === 1 ? "decimal" : "decimales"}; aprueba con{" "}
                {fmt.format(fmt.passingGrade)}. La define la dirección de la escuela.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
