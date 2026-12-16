import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { CalendarCheck, Info } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { formatDateOnly } from "@/features/coursework/lib/datetime";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { cn } from "@/lib/utils";
import { useMyAttendance } from "../api/attendance-api";
import { formatPercentage, isBelowThreshold } from "../lib/labels";
import { AttendanceBadge, AttendanceBar, AttendancePercentage } from "./shared";

const routeApi = getRouteApi("/_app/mi-asistencia");
const WHOLE_CYCLE = "all";

function Kpi({ label, value, alert }: { label: string; value: string; alert?: string }) {
  return (
    <Card className="grid gap-1 p-4">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className={cn("text-2xl font-extrabold tabular-nums", alert && "text-destructive-strong")}>{value}</span>
      {alert && <span className="text-xs font-semibold text-destructive-strong">{alert}</span>}
    </Card>
  );
}

/** Asistencia del alumno (beta app.js:661-673): totales, por materia e incidencias. */
export function MyAttendancePage() {
  const t = useTerminology();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/mi-asistencia" });
  const institution = useInstitution();
  const terms = useTerms();
  const termParam = search.termId ?? institution.data?.currentTermId ?? WHOLE_CYCLE;
  const attendance = useMyAttendance(termParam, { enabled: Boolean(institution.data) });
  const data = attendance.data;

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Asistencia" description="Faltas, retardos y justificaciones." />
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="my-att-term">{t.term}</Label>
        <Select
          id="my-att-term"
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
      ) : attendance.isPending ? (
        <LoadingState />
      ) : attendance.isError ? (
        <ErrorState error={attendance.error} onRetry={() => void attendance.refetch()} />
      ) : data && data.overall.total === 0 ? (
        <EmptyState
          icon={<CalendarCheck className="size-6" aria-hidden="true" />}
          title="Aún no hay asistencia registrada"
          description="Cuando tus docentes pasen lista, aquí verás tu asistencia."
        />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi
              label="Asistencia"
              value={formatPercentage(data.overall.percentage)}
              alert={isBelowThreshold(data.overall.percentage, data.threshold) ? "Bajo el umbral" : undefined}
            />
            <Kpi label="Faltas" value={String(data.overall.absent)} />
            <Kpi label="Retardos" value={String(data.overall.late)} />
            <Kpi label="Justificadas" value={String(data.overall.excused)} />
          </div>

          <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">
            <Card className="grid min-w-0 gap-3">
              <CardTitle>Por materia</CardTitle>
              <ul className="grid gap-3">
                {data.courses.map(({ course, summary }) => (
                  <li key={course.id} className="grid gap-1.5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block font-semibold">{course.subject}</span>
                        <span className="block text-xs text-muted-foreground">
                          {t.group} {course.group} · F {summary.absent} · R {summary.late} · J {summary.excused}
                        </span>
                      </span>
                      <AttendancePercentage value={summary.percentage} threshold={data.threshold} />
                    </div>
                    <AttendanceBar value={summary.percentage} threshold={data.threshold} />
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Umbral de asistencia: {formatPercentage(data.threshold)}. Retardos y justificadas cuentan como
                asistencia.
              </p>
            </Card>

            <Card className="grid min-w-0 gap-3">
              <CardTitle>Incidencias</CardTitle>
              {data.incidents.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin incidencias.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {data.incidents.map((i) => (
                    <li
                      key={`${i.date}|${i.course.subject}|${i.course.group}`}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{i.course.subject}</span>
                        <time dateTime={i.date} className="block text-xs text-muted-foreground">
                          {formatDateOnly(i.date)}
                        </time>
                      </span>
                      <AttendanceBadge status={i.status} />
                    </li>
                  ))}
                </ul>
              )}
              <p className="flex gap-2 rounded-md bg-muted px-3 py-2 text-xs">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Para justificar una falta, entrega tu justificante en la dirección escolar.
              </p>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
