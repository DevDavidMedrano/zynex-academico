import { getRouteApi, Link, Navigate, useNavigate } from "@tanstack/react-router";
import type { Assignment, RosterRow } from "@zynex/contracts";
import { AlarmClock, ArrowLeft, Ban, Eye, Pencil, PencilLine, Trash2, Undo2, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { GradeValue } from "@/features/grading/components/grade-cell";
import { GradePanel } from "@/features/grading/components/grade-panel";
import { RubricTable } from "@/features/grading/components/rubric-table";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { isApiError } from "@/lib/api-client";
import { useAssignment, useAssignmentMutations, useRoster } from "../api/coursework-api";
import { evaluationText, KIND_LABELS, latePolicyText, MODE_LABELS, PUBLICATION_LABELS } from "../lib/labels";
import { DataList, DateTime, DownloadList, LinkList, StatusBadge } from "./shared";

const routeApi = getRouteApi("/_app/actividades/$assignmentId");

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <Card className="grid gap-1 p-4">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="text-2xl font-extrabold tabular-nums">{value}</span>
    </Card>
  );
}

function publicationText(a: Assignment) {
  if (a.publication === "scheduled" && a.publishAt && !a.visible) {
    return (
      <>
        Se publica el <DateTime iso={a.publishAt} />
      </>
    );
  }
  return a.visible ? "Publicada" : PUBLICATION_LABELS[a.publication];
}

function AssignmentInfo({ a }: { a: Assignment }) {
  const t = useTerminology();
  return (
    <Card className="grid min-w-0 gap-4">
      <CardTitle>Detalles</CardTitle>
      <DataList
        items={[
          ["Publicación", publicationText(a)],
          ["Disponible desde", <DateTime key="f" iso={a.availableFrom} />],
          ["Fecha límite", <DateTime key="d" iso={a.dueAt} />],
          ...(a.closesAt ? [["Cierre definitivo", <DateTime key="c" iso={a.closesAt} />] as [string, ReactNode]] : []),
          ["Formas de entrega", a.submissionModes.map((m) => MODE_LABELS[m]).join(", ")],
          ["Intentos", a.maxAttempts === 0 ? "Ilimitados" : String(a.maxAttempts)],
          ["Entregas tardías", latePolicyText(a.latePolicy, a.latePenaltyPct)],
          ["Evaluación", evaluationText(a, t.scale)],
          [
            "Destinatarios",
            a.recipients.mode === "group"
              ? `Todo ${t.groupLower === "sección" ? "la" : "el"} ${t.groupLower}`
              : `${a.recipients.studentIds.length} alumnos específicos`,
          ],
        ]}
      />
      {a.evaluation === "rubric" && a.rubric && (
        <div className="grid gap-2">
          <h3 className="text-sm font-bold">Rúbrica</h3>
          <RubricTable criteria={a.rubric} />
        </div>
      )}
      {a.instructions && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">Instrucciones</h3>
          <p className="whitespace-pre-line text-sm">{a.instructions}</p>
        </div>
      )}
      {(a.files.length > 0 || a.links.length > 0) && (
        <div className="grid gap-2">
          <h3 className="text-sm font-bold">Material de apoyo</h3>
          <DownloadList files={a.files} pathFor={(fileId) => `/api/v1/assignments/${a.id}/files/${fileId}/url`} />
          <LinkList links={a.links} />
        </div>
      )}
    </Card>
  );
}

function RosterTable({ assignment, rows }: { assignment: Assignment; rows: RosterRow[] }) {
  const assignmentId = assignment.id;
  const [grading, setGrading] = useState<RosterRow | null>(null);
  const { setExemption } = useAssignmentMutations();
  const [target, setTarget] = useState<RosterRow | null>(null);
  const exempting = target ? target.status !== "exempt" : true;
  const close = () => {
    setExemption.reset();
    setTarget(null);
  };

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<Users className="size-6" aria-hidden="true" />}
        title="No hay alumnos destinatarios"
        description="Inscribe alumnos en la clase o elige destinatarios al editar la actividad."
      />
    );
  }
  return (
    <>
      <Table label="Entregas por alumno">
        <thead>
          <tr>
            <Th>Alumno</Th>
            <Th>Entrega</Th>
            <Th>Estado</Th>
            <Th>Nota</Th>
            <Th>
              <span className="sr-only">Acciones</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            return (
              <tr key={r.student.id}>
                <Td>
                  <span className="block font-semibold">{r.student.fullName}</span>
                  <span className="block font-mono text-xs text-muted-foreground">{r.student.username}</span>
                </Td>
                <Td className="whitespace-nowrap">
                  {r.lastSubmittedAt ? (
                    <>
                      <DateTime iso={r.lastSubmittedAt} />
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        {r.versions > 1 && <span>Versión {r.versions}</span>}
                        {r.late && (
                          <Badge tone="pending">
                            <AlarmClock className="size-3" aria-hidden="true" /> Tardía
                          </Badge>
                        )}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Sin entrega</span>
                  )}
                </Td>
                <Td>
                  <StatusBadge status={r.status} />
                </Td>
                <Td>
                  <GradeValue
                    value={r.grade?.value ?? null}
                    draft={r.grade ? !r.grade.published : false}
                    needsReview={r.grade?.needsReview}
                    mark={r.cell}
                  />
                </Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {r.versions === 0 && r.status !== "exempt" && (
                      <Button size="sm" variant={r.grade ? "outline" : "default"} onClick={() => setGrading(r)}>
                        <PencilLine aria-hidden="true" /> {r.grade ? "Editar nota" : "Calificar"}{" "}
                        <span className="sr-only">a {r.student.fullName}</span>
                      </Button>
                    )}
                    {r.submissionId && r.versions > 0 && (
                      <Button asChild size="sm">
                        <Link to="/entregas/$submissionId" params={{ submissionId: r.submissionId }}>
                          <Eye aria-hidden="true" /> Revisar{" "}
                          <span className="sr-only">entrega de {r.student.fullName}</span>
                        </Link>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setTarget(r)}>
                      {r.status === "exempt" ? (
                        <>
                          <Undo2 aria-hidden="true" /> Quitar exento
                        </>
                      ) : (
                        <>
                          <Ban aria-hidden="true" /> Exentar
                        </>
                      )}
                      <span className="sr-only">a {r.student.fullName}</span>
                    </Button>
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <p className="text-xs text-muted-foreground">
        SC = sin calificar · NE = no entregó · EX = exento · — = en plazo · <i>cursiva</i> = nota en borrador. Un
        faltante no se convierte en cero; para registrar un 0 explícito usa «Calificar».
      </p>
      <ConfirmDialog
        open={target !== null}
        onClose={close}
        title={exempting ? "Exentar alumno" : "Quitar exento"}
        confirmLabel={exempting ? "Exentar" : "Quitar exento"}
        destructive={exempting}
        pending={setExemption.isPending}
        error={setExemption.error}
        onConfirm={() =>
          target &&
          setExemption.mutate(
            { id: assignmentId, studentId: target.student.id, exempt: exempting },
            { onSuccess: close },
          )
        }
      >
        <p>
          {exempting
            ? `${target?.student.fullName} no tendrá que entregar esta actividad y no contará en su calificación.`
            : `${target?.student.fullName} volverá a tener esta actividad pendiente.`}
        </p>
      </ConfirmDialog>
      <Dialog
        open={grading !== null}
        onClose={() => setGrading(null)}
        title={grading ? `Calificar a ${grading.student.fullName}` : "Calificar"}
        description="Registro manual sin entrega en línea (actividad presencial o cero explícito)."
        className="max-w-xl"
      >
        {grading && <GradePanel assignment={assignment} studentId={grading.student.id} latestVersion={null} />}
      </Dialog>
    </>
  );
}

/** Detalle del docente (beta app.js:998-1030): indicadores, entregas por alumno, exentos, editar y borrar. */
export function TeacherAssignmentPage() {
  const { assignmentId } = routeApi.useParams();
  const t = useTerminology();
  const navigate = useNavigate();
  const assignment = useAssignment(assignmentId);
  const roster = useRoster(assignmentId);
  const { remove } = useAssignmentMutations();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const back = (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/actividades">
        <ArrowLeft aria-hidden="true" /> Actividades
      </Link>
    </Button>
  );
  if (assignment.isPending)
    return (
      <div className="grid gap-6">
        {back}
        <LoadingState />
      </div>
    );
  if (assignment.isError) {
    return (
      <div className="grid gap-6">
        {back}
        <ErrorState error={assignment.error} onRetry={() => void assignment.refetch()} />
      </div>
    );
  }
  const a = assignment.data;
  // Los exámenes en línea se administran en su propia pantalla.
  if (a.evaluation === "quiz") return <Navigate to="/examenes/$examId/resultados" params={{ examId: a.id }} replace />;
  const rows = roster.data?.rows ?? [];
  const exempt = rows.filter((r) => r.status === "exempt").length;
  const submitted = rows.filter((r) => r.versions > 0).length;
  const inPersonOnly = a.submissionModes.length === 1 && a.submissionModes[0] === "in_person";
  const locked = isApiError(remove.error, 409);

  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader
        title={a.title}
        description={
          <>
            {KIND_LABELS[a.kind]} · {a.course.subject} · {t.group} {a.course.group} · Límite: <DateTime iso={a.dueAt} />
          </>
        }
        actions={
          <>
            <Button asChild variant="dark">
              <Link to="/actividades/$assignmentId/editar" params={{ assignmentId: a.id }}>
                <Pencil aria-hidden="true" /> Editar
              </Link>
            </Button>
            <Button variant="outline" onClick={() => setConfirmDelete(true)}>
              <Trash2 aria-hidden="true" /> Borrar
            </Button>
          </>
        }
      />
      {a.publication === "draft" && (
        <Notice tone="warning">Esta actividad es un borrador: los alumnos todavía no la ven.</Notice>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Destinatarios" value={roster.data ? rows.length : "—"} />
        <Kpi label={inPersonOnly ? "Entregas en línea" : "Entregaron"} value={roster.data ? submitted : "—"} />
        <Kpi
          label="Sin entregar"
          value={roster.data ? (inPersonOnly ? "—" : Math.max(0, rows.length - submitted - exempt)) : "—"}
        />
        <Kpi label="Exentos" value={roster.data ? exempt : "—"} />
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <section aria-labelledby="entregas" className="grid min-w-0 gap-3">
          <h2 id="entregas" className="text-lg font-bold">
            Entregas
          </h2>
          {roster.isPending ? (
            <LoadingState />
          ) : roster.isError ? (
            <ErrorState error={roster.error} onRetry={() => void roster.refetch()} />
          ) : (
            <RosterTable assignment={a} rows={rows} />
          )}
        </section>
        <AssignmentInfo a={a} />
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          remove.reset();
          setConfirmDelete(false);
        }}
        title="Borrar actividad"
        confirmLabel="Borrar"
        destructive
        pending={remove.isPending}
        error={locked ? undefined : remove.error}
        onConfirm={() => remove.mutate(a.id, { onSuccess: () => void navigate({ to: "/actividades" }) })}
      >
        <p>
          Se borrará <b>{a.title}</b> con su configuración. Esta acción no se puede deshacer.
        </p>
        {locked && (
          <Notice tone="warning" title="No se puede borrar">
            {remove.error?.message} Puedes editarla o pasarla a borrador.
          </Notice>
        )}
      </ConfirmDialog>
    </div>
  );
}
