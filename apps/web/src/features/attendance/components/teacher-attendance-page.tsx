import { getRouteApi, useNavigate } from "@tanstack/react-router";
import type { CourseAttendance } from "@zynex/contracts";
import { CalendarCheck, Users } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { useCourses } from "@/features/academic/api/academic-api";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatDateOnly, todayInZone } from "@/features/coursework/lib/datetime";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useCourseAttendance, useRollCall } from "../api/attendance-api";
import { formatPercentage } from "../lib/labels";
import { RollCallForm } from "./roll-call-form";
import { AttendancePercentage } from "./shared";

const routeApi = getRouteApi("/_app/asistencia");
const WHOLE_CYCLE = "all";

function SummaryTable({ data }: { data: CourseAttendance }) {
  return (
    <Table
      label="Resumen de asistencia por alumno"
      wrapperClassName="bg-card"
      className="[&_td]:px-2 [&_th]:px-2 sm:[&_td]:px-3 sm:[&_th]:px-3"
    >
      <thead>
        <tr>
          <Th>Alumno</Th>
          <Th className="text-center">
            <abbr title="Faltas">F</abbr>
          </Th>
          <Th className="text-center">
            <abbr title="Retardos">R</abbr>
          </Th>
          <Th className="text-center">
            <abbr title="Justificadas">J</abbr>
          </Th>
          <Th className="text-right">
            <span className="hidden sm:inline">Asistencia</span>
            <abbr title="Asistencia" className="sm:hidden">
              %
            </abbr>
          </Th>
        </tr>
      </thead>
      <tbody>
        {data.students.map((s) => (
          <tr key={s.id}>
            <Td className="min-w-32">
              <span className="block font-semibold">{s.fullName}</span>
              <span className="block font-mono text-xs text-muted-foreground">{s.username}</span>
            </Td>
            <Td className="text-center tabular-nums">{s.summary.absent}</Td>
            <Td className="text-center tabular-nums">{s.summary.late}</Td>
            <Td className="text-center tabular-nums">{s.summary.excused}</Td>
            <Td className="text-right">
              <AttendancePercentage value={s.summary.percentage} threshold={data.threshold} />
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Pase de lista y resumen del periodo del docente (beta app.js:1220-1246). */
export function TeacherAttendancePage() {
  const t = useTerminology();
  const tz = useTimeZone();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/asistencia" });
  const institution = useInstitution();
  const courses = useCourses();
  const terms = useTerms();
  const courseId = search.courseId ?? courses.data?.[0]?.id ?? "";
  const date = search.date ?? (institution.data ? todayInZone(tz) : "");
  const termParam = search.termId ?? institution.data?.currentTermId ?? WHOLE_CYCLE;
  const rollCall = useRollCall(courseId, date);
  const summary = useCourseAttendance(courseId, termParam);
  const today = rollCall.data?.today ?? (institution.data ? todayInZone(tz) : undefined);

  const setFilter = (patch: { courseId?: string; date?: string; termId?: string }) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  if (courses.isPending || institution.isPending) return <LoadingState />;
  const failed = courses.isError ? courses : institution.isError ? institution : null;
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!courses.data?.length) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Asistencia" />
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="Aún no tienes clases asignadas"
          description="La dirección de tu escuela te asigna las clases."
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Asistencia" description="Registro de faltas, retardos y justificaciones." />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <div className="grid gap-1.5">
          <Label htmlFor="att-course">Clase</Label>
          <Select id="att-course" value={courseId} onChange={(e) => setFilter({ courseId: e.target.value })}>
            {courses.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="att-date">Fecha</Label>
          <Input
            id="att-date"
            type="date"
            value={date}
            max={today}
            aria-describedby="att-date-hint"
            onChange={(e) => {
              if (e.target.value) setFilter({ date: e.target.value });
            }}
          />
          <p id="att-date-hint" className="text-xs text-muted-foreground">
            Puedes corregir días pasados; no se registran fechas futuras.
          </p>
        </div>
      </div>

      <Card className="grid min-w-0 gap-4 p-4 sm:p-5">
        <div>
          <CardTitle>Pase de lista</CardTitle>
          <CardDescription>
            {date ? formatDateOnly(date) : "Elige una fecha"}
            {rollCall.data?.saved ? " · ya registrado" : ""}
          </CardDescription>
        </div>
        {rollCall.isPending ? (
          <LoadingState />
        ) : rollCall.isError ? (
          <ErrorState error={rollCall.error} onRetry={() => void rollCall.refetch()} />
        ) : rollCall.data.date > rollCall.data.today ? (
          <Notice tone="warning">No se registra asistencia en fechas futuras. Elige hoy o un día anterior.</Notice>
        ) : rollCall.data.students.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" aria-hidden="true" />}
            title="La clase no tiene alumnos inscritos"
          />
        ) : (
          <RollCallForm key={`${courseId}|${rollCall.data.date}`} courseId={courseId} data={rollCall.data} />
        )}
      </Card>

      <section aria-labelledby="att-summary" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="att-summary" className="text-lg font-bold">
              Resumen del {t.termLower}
            </h2>
            {summary.data && (
              <p className="text-sm text-muted-foreground">
                {summary.data.dates.length === 1 ? "1 día registrado" : `${summary.data.dates.length} días registrados`}{" "}
                · umbral {formatPercentage(summary.data.threshold)}
              </p>
            )}
          </div>
          <div className="grid w-full gap-1.5 sm:w-56">
            <Label htmlFor="att-term">{t.term}</Label>
            <Select id="att-term" value={termParam} onChange={(e) => setFilter({ termId: e.target.value })}>
              {terms.data?.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.name}
                </option>
              ))}
              <option value={WHOLE_CYCLE}>Todo el ciclo</option>
            </Select>
          </div>
        </div>
        {summary.isPending ? (
          <LoadingState />
        ) : summary.isError ? (
          <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        ) : summary.data.students.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" aria-hidden="true" />}
            title="La clase no tiene alumnos inscritos"
          />
        ) : summary.data.dates.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck className="size-6" aria-hidden="true" />}
            title="Aún no hay asistencia registrada en este periodo"
          />
        ) : (
          <SummaryTable data={summary.data} />
        )}
        <p className="text-xs text-muted-foreground">
          F = faltas · R = retardos · J = justificadas. Retardos y justificadas cuentan como asistencia. «—» = sin
          registros. La asistencia no cambia la calificación.
        </p>
      </section>
    </div>
  );
}
