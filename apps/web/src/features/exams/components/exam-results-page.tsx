import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import type { ExamResults } from "@zynex/contracts";
import {
  AlarmClock,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  type LucideIcon,
  Pencil,
  PlayCircle,
  Undo2,
  Users,
} from "lucide-react";
import { useState } from "react";
import { DownloadCsvButton } from "@/components/export/export-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { useAssignmentMutations } from "@/features/coursework/api/coursework-api";
import { DateTime } from "@/features/coursework/components/shared";
import { GradeValue } from "@/features/grading/components/grade-cell";
import { formatPoints, useGradeFormat } from "@/features/grading/lib/format";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { examKeys, useExamResults, useTeacherExam } from "../api/exams-api";
import { durationText } from "../lib/labels";

const routeApi = getRouteApi("/_app/examenes/$examId/resultados");

type Row = ExamResults["rows"][number];
type Tone = "neutral" | "success" | "pending" | "danger";

function rowStatus(row: Row, closed: boolean): { label: string; tone: Tone; icon: LucideIcon } {
  switch (row.status) {
    case "not_started":
      return closed
        ? { label: "No presentó", tone: "danger", icon: AlarmClock }
        : { label: "Sin presentar", tone: "neutral", icon: Clock };
    case "in_progress":
      return { label: "En curso", tone: "pending", icon: PlayCircle };
    case "pending":
      return { label: "Por revisar", tone: "pending", icon: Eye };
    case "draft":
      return { label: "Nota en borrador", tone: "neutral", icon: FileEdit };
    case "graded":
      return { label: "Calificado", tone: "success", icon: CheckCircle2 };
    case "exempt":
      return { label: "Exento", tone: "neutral", icon: Ban };
  }
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card className="grid gap-1 p-4">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="text-2xl font-extrabold tabular-nums">{value}</span>
    </Card>
  );
}

/** Resultados del examen por alumno (beta app.js:2184-2220). La nota es la del mejor intento. */
export function ExamResultsPage() {
  const { examId } = routeApi.useParams();
  const t = useTerminology();
  const fmt = useGradeFormat();
  const queryClient = useQueryClient();
  const exam = useTeacherExam(examId);
  const results = useExamResults(examId);
  const { setExemption } = useAssignmentMutations();
  const [target, setTarget] = useState<Row | null>(null);

  const back = (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/examenes">
        <ArrowLeft aria-hidden="true" /> Exámenes
      </Link>
    </Button>
  );
  const failed = exam.isError ? exam : results.isError ? results : null;
  if (failed) {
    return (
      <div className="grid gap-6">
        {back}
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      </div>
    );
  }
  if (!exam.data || !results.data) {
    return (
      <div className="grid gap-6">
        {back}
        <LoadingState />
      </div>
    );
  }

  const a = exam.data.assignment;
  const rows = [...results.data.rows].sort((x, y) => x.student.fullName.localeCompare(y.student.fullName, "es"));
  const expected = rows.filter((r) => r.status !== "exempt");
  const presented = expected.filter((r) => r.attempts > 0 && r.status !== "in_progress").length;
  const values = expected.map((r) => r.value).filter((v): v is number => v !== null);
  const avg = values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
  const toReview = rows.filter((r) => r.status === "pending").length;
  const closed = Date.parse(a.dueAt) <= Date.now();
  const exempting = target ? target.status !== "exempt" : true;
  const closeDialog = () => {
    setExemption.reset();
    setTarget(null);
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader
        title={`Resultados: ${a.title}`}
        description={
          <>
            {a.course.subject} · {t.group} {a.course.group} · {exam.data.questions.length} preguntas ·{" "}
            {formatPoints(results.data.maxPoints)} puntos · {durationText(exam.data.settings.durationMinutes)} · Límite:{" "}
            <DateTime iso={a.dueAt} />
          </>
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/examenes/$examId/editar" params={{ examId }}>
                <Pencil aria-hidden="true" /> Editar examen
              </Link>
            </Button>
            <DownloadCsvButton path={`/api/v1/exams/${examId}/results.csv`} fallbackName="resultados-examen.csv" />
          </>
        }
      />
      {a.publication === "draft" && (
        <Notice tone="warning">Este examen es un borrador: los alumnos todavía no lo ven.</Notice>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Presentaron" value={`${presented}/${expected.length}`} />
        <Kpi label="Promedio" value={fmt.format(avg)} />
        <Kpi
          label="Más alta / más baja"
          value={values.length ? `${fmt.format(Math.max(...values))} / ${fmt.format(Math.min(...values))}` : "—"}
        />
        <Kpi label="Por revisar" value={String(toReview)} />
      </div>
      {exam.data.settings.publish === "batch" && (
        <Notice>
          Este examen publica las notas en lote: las que están en borrador se publican desde «Evaluaciones» o
          «Calificaciones».
        </Notice>
      )}

      <section aria-labelledby="alumnos" className="grid min-w-0 gap-3">
        <h2 id="alumnos" className="text-lg font-bold">
          Alumnos
        </h2>
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-6" aria-hidden="true" />}
            title="No hay alumnos destinatarios"
            description="Inscribe alumnos en la clase o elige destinatarios al editar el examen."
          />
        ) : (
          <>
            <Table label="Resultados por alumno">
              <thead>
                <tr>
                  <Th>Alumno</Th>
                  <Th>Estado</Th>
                  <Th>Intentos</Th>
                  <Th>Nota{t.scale ? ` (${t.scale})` : ""}</Th>
                  <Th>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = rowStatus(r, closed);
                  const Icon = s.icon;
                  return (
                    <tr key={r.student.id}>
                      <Td>
                        <span className="block font-semibold">{r.student.fullName}</span>
                        <span className="block font-mono text-xs whitespace-nowrap text-muted-foreground">
                          {r.student.username}
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={s.tone}>
                          <Icon className="size-3" aria-hidden="true" /> {s.label}
                        </Badge>
                        {r.lastSubmittedAt && (
                          <span className="mt-1 block text-xs whitespace-nowrap text-muted-foreground">
                            <DateTime iso={r.lastSubmittedAt} />
                          </span>
                        )}
                      </Td>
                      <Td className="tabular-nums">{r.attempts}</Td>
                      <Td>
                        <GradeValue
                          value={r.status === "exempt" ? null : r.value}
                          mark={r.status === "exempt" ? "EX" : null}
                          draft={r.status === "draft" || r.status === "pending"}
                        />
                      </Td>
                      <Td>
                        <div className="flex justify-end gap-1.5">
                          {r.bestAttemptId && (
                            <Button asChild size="sm" variant={r.status === "pending" ? "default" : "outline"}>
                              <Link to="/examenes/intentos/$attemptId" params={{ attemptId: r.bestAttemptId }}>
                                <Eye aria-hidden="true" /> Revisar
                                <span className="sr-only"> el examen de {r.student.fullName}</span>
                              </Link>
                            </Button>
                          )}
                          {r.status !== "in_progress" && (
                            <Button size="sm" variant="ghost" onClick={() => setTarget(r)}>
                              {r.status === "exempt" ? (
                                <>
                                  <Undo2 aria-hidden="true" /> Quitar exento
                                </>
                              ) : (
                                <>
                                  <Ban aria-hidden="true" /> Exentar
                                </>
                              )}
                              <span className="sr-only"> a {r.student.fullName}</span>
                            </Button>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            <p className="text-xs text-muted-foreground">
              Cuenta el mejor intento. <i>Cursiva</i> = nota en borrador o pendiente de revisión. Un examen sin
              presentar no se convierte en cero.
            </p>
          </>
        )}
      </section>

      <ConfirmDialog
        open={target !== null}
        onClose={closeDialog}
        title={exempting ? "Exentar alumno" : "Quitar exento"}
        confirmLabel={exempting ? "Exentar" : "Quitar exento"}
        destructive={exempting}
        pending={setExemption.isPending}
        error={setExemption.error}
        onConfirm={() =>
          target &&
          setExemption.mutate(
            { id: examId, studentId: target.student.id, exempt: exempting },
            {
              onSuccess: async () => {
                await queryClient.invalidateQueries({ queryKey: examKeys.all });
                closeDialog();
              },
            },
          )
        }
      >
        <p>
          {exempting
            ? `${target?.student.fullName} no tendrá que presentar este examen y no contará en su calificación.`
            : `${target?.student.fullName} volverá a tener el examen pendiente.`}
        </p>
      </ConfirmDialog>
    </div>
  );
}
