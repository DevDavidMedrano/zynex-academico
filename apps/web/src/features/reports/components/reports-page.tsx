import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import type { FollowUpReason, FollowUpReport } from "@zynex/contracts";
import { AlertTriangle, BarChart3, Flag, Loader2, Users } from "lucide-react";
import type { ReactNode } from "react";
import { DownloadCsvButton, PrintButton, PrintHeader } from "@/components/export/export-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { useCourses } from "@/features/academic/api/academic-api";
import { formatPercentage } from "@/features/attendance/lib/labels";
import { useMe } from "@/features/auth/api/auth-api";
import { useGradeFormat, WHOLE_CYCLE } from "@/features/grading/lib/format";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { cn } from "@/lib/utils";
import { followUpQuery, useFollowUpReport } from "../api/reports-api";

const routeApi = getRouteApi("/_app/reportes");

export const REASON_LABELS: Record<FollowUpReason, string> = {
  low_average: "Promedio bajo",
  attendance: "Asistencia",
  missing_work: "No entregas",
};

const DISCLAIMER = "Indicadores de seguimiento, no diagnósticos del estudiante.";

function Kpi({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="grid content-start gap-1 p-4 print:p-2 print:shadow-none">
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

/** Valor de la tabla; si el servidor lo marcó como motivo, va en rojo **y** con icono y texto. `null` → «—». */
function Flagged({ text, flagged, isNull }: { text: string; flagged: boolean; isNull?: boolean }) {
  if (isNull) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Sin datos</span>
      </span>
    );
  }
  return (
    <span className={cn("inline-flex flex-col items-end tabular-nums", flagged && "text-destructive-strong")}>
      <b className={cn(!flagged && "font-medium")}>{text}</b>
      {flagged && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold">
          <AlertTriangle className="size-3" aria-hidden="true" /> bajo el umbral
        </span>
      )}
    </span>
  );
}

function ReasonChips({ reasons }: { reasons: FollowUpReason[] }) {
  if (reasons.length === 0) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Sin motivos</span>
      </span>
    );
  }
  return (
    <span className="flex flex-wrap gap-1">
      {reasons.map((r) => (
        <Badge key={r} tone="danger">
          <Flag className="size-3" aria-hidden="true" /> {REASON_LABELS[r]}
        </Badge>
      ))}
    </span>
  );
}

function FollowUpTable({ rows, groupWord }: { rows: FollowUpReport["rows"]; groupWord: string }) {
  const fmt = useGradeFormat();
  return (
    <Table
      label="Seguimiento por alumno"
      wrapperClassName="bg-card print:overflow-visible print:border-0"
      className="print:text-xs"
    >
      <thead>
        <tr>
          <Th>Clase</Th>
          <Th>Alumno</Th>
          <Th className="text-right">Promedio</Th>
          <Th className="text-right">Asistencia %</Th>
          <Th className="text-right">% Entregas</Th>
          <Th className="text-right">No entregadas</Th>
          <Th className="text-right">Pendientes</Th>
          <Th>Motivos</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.course.id}|${r.student.id}`}>
            <Td className="min-w-36">
              <span className="block font-medium">{r.course.subject}</span>
              <span className="block text-xs text-muted-foreground">
                {groupWord} {r.course.group}
              </span>
            </Td>
            <Td className="min-w-40">
              <span className="block font-semibold">{r.student.fullName}</span>
              <span className="block font-mono text-xs text-muted-foreground">{r.student.username}</span>
            </Td>
            <Td className="text-right">
              <Flagged
                text={fmt.format(r.final)}
                flagged={r.reasons.includes("low_average")}
                isNull={r.final === null}
              />
            </Td>
            <Td className="text-right">
              <Flagged
                text={formatPercentage(r.attendance)}
                flagged={r.reasons.includes("attendance")}
                isNull={r.attendance === null}
              />
            </Td>
            <Td className="text-right">
              <Flagged text={formatPercentage(r.delivery)} flagged={false} isNull={r.delivery === null} />
            </Td>
            <Td className="text-right">
              <Flagged text={String(r.missing)} flagged={r.reasons.includes("missing_work")} />
            </Td>
            <Td className="text-right tabular-nums">{r.pending}</Td>
            <Td className="min-w-36">
              <ReasonChips reasons={r.reasons} />
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

/** Reporte de seguimiento del docente (beta app.js:1255-1287). Los motivos y umbrales los calcula el servidor. */
export function ReportsPage() {
  const t = useTerminology();
  const fmt = useGradeFormat();
  const me = useMe().data;
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/reportes" });
  const institution = useInstitution();
  const courses = useCourses();
  const terms = useTerms();

  const courseId = search.courseId ?? "";
  const termParam = search.termId ?? institution.data?.currentTermId ?? WHOLE_CYCLE;
  const onlyAtRisk = search.onlyAtRisk ?? false;
  const filters = { courseId, termId: termParam, onlyAtRisk };
  const report = useFollowUpReport(filters);

  const setFilter = (patch: { courseId?: string; termId?: string; onlyAtRisk?: boolean }) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  if (courses.isPending || institution.isPending) return <LoadingState />;
  const failed = courses.isError ? courses : institution.isError ? institution : null;
  if (failed) return <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!courses.data?.length) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Reportes" />
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="Aún no tienes clases asignadas"
          description="La dirección de tu escuela te asigna las clases."
        />
      </div>
    );
  }

  const course = courses.data.find((c) => c.id === courseId);
  const courseText = course ? `${course.subject.name} · ${t.group} ${course.group.name}` : "Todas las clases";
  const termText =
    termParam === WHOLE_CYCLE ? "Todo el ciclo" : (terms.data?.find((x) => x.id === termParam)?.name ?? t.term);
  const data = report.data;
  const ready = Boolean(data) && !report.isError;

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Reportes"
        description="Indicadores de entregas, promedios y asistencia por alumno."
        actions={
          <>
            <PrintButton disabled={!ready} />
            <DownloadCsvButton
              path={`/api/v1/reports/follow-up.csv${followUpQuery(filters)}`}
              fallbackName="seguimiento.csv"
              disabled={!ready}
            />
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-3xl lg:grid-cols-[1fr_1fr_auto] lg:items-end print:hidden">
        <div className="grid gap-1.5">
          <Label htmlFor="rp-course">Clase</Label>
          <Select
            id="rp-course"
            value={courseId}
            onChange={(e) => setFilter({ courseId: e.target.value || undefined })}
          >
            <option value="">Todas las clases</option>
            {courses.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="rp-term">{t.term}</Label>
          <Select id="rp-term" value={termParam} onChange={(e) => setFilter({ termId: e.target.value })}>
            {terms.data?.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
            <option value={WHOLE_CYCLE}>Todo el ciclo</option>
          </Select>
        </div>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold sm:col-span-2 lg:col-span-1">
          <input
            type="checkbox"
            className="size-4 accent-foreground"
            checked={onlyAtRisk}
            onChange={(e) => setFilter({ onlyAtRisk: e.target.checked || undefined })}
          />
          Solo alumnos en seguimiento
        </label>
      </div>

      {report.isPending ? (
        <LoadingState label="Calculando indicadores…" />
      ) : report.isError ? (
        <ErrorState error={report.error} onRetry={() => void report.refetch()} />
      ) : data ? (
        <section data-print-area aria-labelledby="rp-title" className="grid min-w-0 gap-4">
          <PrintHeader
            title="Reporte de seguimiento"
            details={[
              me ? `Docente: ${me.fullName}` : null,
              `Clase: ${courseText} · ${t.term}: ${termText}${onlyAtRisk ? " · Solo alumnos en seguimiento" : ""}`,
            ].filter(Boolean)}
          />
          <h2 id="rp-title" className="sr-only">
            Resultados: {courseText}, {termText}
          </h2>
          <div aria-live="polite" className="empty:hidden print:hidden">
            {report.isFetching && report.isPlaceholderData ? (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Actualizando…
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
            <Kpi label="Promedio" value={fmt.format(data.kpis.average)} hint={fmt.scale ? `Escala ${t.scale}` : null} />
            <Kpi label="Asistencia promedio" value={formatPercentage(data.kpis.attendance)} />
            <Kpi label="Entregas" value={formatPercentage(data.kpis.delivery)} />
            <Kpi
              label="En seguimiento"
              value={data.kpis.atRisk}
              hint={`Promedio < ${fmt.format(data.thresholds.risk)}, asistencia < ${formatPercentage(
                data.thresholds.attendance,
              )} o ${data.thresholds.missingWork}+ no entregadas`}
            />
          </div>

          {data.rows.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="size-6" aria-hidden="true" />}
              title={onlyAtRisk ? "Sin alumnos en seguimiento" : "No hay alumnos inscritos en estas clases"}
              description={
                onlyAtRisk ? "Ningún alumno cumple los motivos de seguimiento con estos filtros." : undefined
              }
            />
          ) : (
            <FollowUpTable rows={data.rows} groupWord={t.group} />
          )}

          <p className="text-xs text-muted-foreground">
            <strong>{DISCLAIMER}</strong> «—» = sin datos (no cuenta como cero). El promedio incluye notas en borrador
            (solo tú lo ves). Los umbrales los define la dirección en Configuración.{" "}
            <Link to="/evaluaciones" className="font-semibold underline print:hidden">
              Ir a Evaluaciones
            </Link>
          </p>
        </section>
      ) : null}
    </div>
  );
}
