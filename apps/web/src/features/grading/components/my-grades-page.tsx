import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { type MyGrades, StudentStatusSchema } from "@zynex/contracts";
import { RotateCcw, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { DateTime, StatusBadge } from "@/features/coursework/components/shared";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { cn } from "@/lib/utils";
import { useMyGrades } from "../api/grading-api";
import { CATEGORY_LABELS, QUALITATIVE_LABELS, useGradeFormat, WHOLE_CYCLE } from "../lib/format";
import { RubricTable } from "./rubric-table";

const routeApi = getRouteApi("/_app/mis-calificaciones");

type CourseGrades = MyGrades["courses"][number];
type Item = CourseGrades["items"][number];

function Kpi({ label, value, hint, failing }: { label: string; value: string; hint?: string; failing?: boolean }) {
  return (
    <Card className="grid gap-1 p-4">
      <span className="truncate text-xs font-semibold text-muted-foreground" title={label}>
        {label}
      </span>
      <span className={cn("text-2xl font-extrabold tabular-nums", failing && "text-destructive-strong")}>
        {value}
        {failing && <span className="sr-only"> (por debajo del mínimo aprobatorio)</span>}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </Card>
  );
}

function ItemRow({ item }: { item: Item }) {
  const fmt = useGradeFormat();
  const status = StudentStatusSchema.safeParse(item.status);
  const hasDetail = Boolean(item.feedback || item.rubric?.length);
  return (
    <li className="grid gap-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="min-w-0">
          <Link
            to="/mis-actividades/$assignmentId"
            params={{ assignmentId: item.assignmentId }}
            className="font-semibold hover:underline"
          >
            {item.title}
          </Link>
          <span className="block text-xs text-muted-foreground">
            {CATEGORY_LABELS[item.category]} · Límite: <DateTime iso={item.dueAt} withTime={false} />
          </span>
        </span>
        <span className="flex flex-col items-end gap-1 text-right">
          <b className={cn("tabular-nums", fmt.isFailing(item.value) && "text-destructive-strong")}>
            {item.value === null ? (
              <>
                <span aria-hidden="true">—</span>
                <span className="sr-only">Sin nota publicada</span>
              </>
            ) : (
              fmt.withScale(item.value)
            )}
          </b>
          {item.qualitativeLevel && <span className="text-xs">{QUALITATIVE_LABELS[item.qualitativeLevel]}</span>}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {status.success && <StatusBadge status={status.data} />}
        {item.inRevision && (
          <Badge tone="pending">
            <RotateCcw className="size-3" aria-hidden="true" /> En corrección
          </Badge>
        )}
        {item.penaltyPct > 0 && (
          <span className="text-xs text-muted-foreground">Incluye {item.penaltyPct} % de penalización</span>
        )}
      </div>
      {hasDetail && (
        <details className="group rounded-md border border-border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-semibold">Retroalimentación{item.rubric ? " y rúbrica" : ""}</summary>
          <div className="mt-2 grid gap-2">
            {item.feedback && <p className="whitespace-pre-line break-words">{item.feedback}</p>}
            {item.rubric && <RubricTable criteria={item.rubric} withPoints />}
          </div>
        </details>
      )}
    </li>
  );
}

function CourseCard({ c }: { c: CourseGrades }) {
  const t = useTerminology();
  const fmt = useGradeFormat();
  return (
    <Card className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{c.course.subject}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {t.group} {c.course.group}
          </p>
        </div>
        <p className="text-right">
          <span className="block text-xs font-semibold text-muted-foreground">Calificación</span>
          <b className={cn("text-xl tabular-nums", fmt.isFailing(c.final) && "text-destructive-strong")}>
            {fmt.withScale(c.final)}
          </b>
        </p>
      </div>
      <Table
        label={`Ponderación de ${c.course.subject}`}
        className="text-sm [&_td]:px-1.5 [&_th]:px-1.5 sm:[&_td]:px-2 sm:[&_th]:px-2"
      >
        <thead>
          <tr>
            <Th>Categoría</Th>
            <Th className="text-right">Peso</Th>
            <Th className="text-right">Promedio</Th>
            <Th className="text-right">Aporte</Th>
          </tr>
        </thead>
        <tbody>
          {c.categories.map((cat) => (
            <tr key={cat.category}>
              <Td>{CATEGORY_LABELS[cat.category]}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{cat.weight} %</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmt.format(cat.average)}</Td>
              <Td className="whitespace-nowrap text-right tabular-nums">{fmt.format(cat.contribution)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="text-xs text-muted-foreground">
        Las categorías sin notas no cuentan; su peso se reparte entre las demás.
      </p>
      {c.items.length > 0 ? (
        <ul className="divide-y divide-border">
          {c.items.map((item) => (
            <ItemRow key={item.assignmentId} item={item} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No hay actividades en este periodo.</p>
      )}
    </Card>
  );
}

/** «Calificaciones» del alumno (beta app.js:634-655): solo notas publicadas, por materia y periodo. */
export function MyGradesPage() {
  const t = useTerminology();
  const fmt = useGradeFormat();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/mis-calificaciones" });
  const institution = useInstitution();
  const terms = useTerms();
  const termParam = search.termId ?? institution.data?.currentTermId ?? WHOLE_CYCLE;
  const grades = useMyGrades(termParam === WHOLE_CYCLE ? "" : termParam, { enabled: Boolean(institution.data) });

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Calificaciones" description="Resultados por actividad, materia y periodo." />
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="my-term">{t.term}</Label>
        <Select
          id="my-term"
          value={termParam}
          onChange={(e) => void navigate({ search: { termId: e.target.value }, replace: true })}
        >
          {terms.data?.map((term) => (
            <option key={term.id} value={term.id}>
              {term.name}
            </option>
          ))}
          <option value={WHOLE_CYCLE}>Todo el ciclo</option>
        </Select>
      </div>

      {institution.isError ? (
        <ErrorState error={institution.error} onRetry={() => void institution.refetch()} />
      ) : grades.isPending ? (
        <LoadingState />
      ) : grades.isError ? (
        <ErrorState error={grades.error} onRetry={() => void grades.refetch()} />
      ) : grades.data.courses.length === 0 ? (
        <EmptyState
          icon={<Star className="size-6" aria-hidden="true" />}
          title="Aún no tienes calificaciones"
          description="Cuando tus docentes publiquen notas, aparecerán aquí."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Promedio general"
              value={fmt.format(grades.data.average)}
              hint={fmt.scale ? `Escala ${t.scale} · aprueba con ${fmt.format(fmt.passingGrade)}` : undefined}
              failing={fmt.isFailing(grades.data.average)}
            />
            {grades.data.courses.map((c) => (
              <Kpi
                key={c.course.id}
                label={c.course.subject}
                value={fmt.format(c.final)}
                hint={`${t.group} ${c.course.group}`}
                failing={fmt.isFailing(c.final)}
              />
            ))}
          </div>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            {grades.data.courses.map((c) => (
              <CourseCard key={c.course.id} c={c} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Solo ves notas publicadas. Las actividades no entregadas o sin calificar no se convierten en cero.
          </p>
        </>
      )}
    </div>
  );
}
