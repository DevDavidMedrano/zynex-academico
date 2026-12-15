import { getRouteApi, Link, Navigate } from "@tanstack/react-router";
import type { InstitutionSettings, Receipt, StudentAssignment, Version } from "@zynex/contracts";
import { ArrowLeft, Info, MapPin, Receipt as ReceiptIcon, RotateCcw } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useMe } from "@/features/auth/api/auth-api";
import { RubricTable } from "@/features/grading/components/rubric-table";
import { StudentGradeCard } from "@/features/grading/components/student-grade-card";
import { useInstitution } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useMyAssignment } from "../api/coursework-api";
import { formatRelative } from "../lib/datetime";
import { evaluationText, KIND_LABELS, latePolicyText, MODE_LABELS } from "../lib/labels";
import { ReceiptDialog } from "./receipt-dialog";
import { DataList, DateTime, DownloadList, LinkList, StatusBadge } from "./shared";
import { SubmissionForm } from "./submission-form";
import { VersionView } from "./version-view";

const routeApi = getRouteApi("/_app/mis-actividades/$assignmentId");

function AssignmentDetails({ data }: { data: StudentAssignment }) {
  const t = useTerminology();
  const a = data.assignment;
  const inPersonOnly = a.submissionModes.length === 1 && a.submissionModes[0] === "in_person";
  const used = data.submission?.versions.length ?? 0;
  const newDeadline = data.effectiveDueAt !== a.dueAt;
  return (
    <Card className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusBadge status={data.status} />
        {!inPersonOnly && (data.status === "pending" || data.status === "revision_requested") && (
          <span className="text-sm text-muted-foreground">Vence {formatRelative(data.effectiveDueAt)}</span>
        )}
      </div>
      <DataList
        items={[
          [
            "Fecha límite",
            <span key="d">
              <DateTime iso={data.effectiveDueAt} />
              {newDeadline && <span className="text-muted-foreground"> (nuevo plazo de corrección)</span>}
            </span>,
          ],
          ...(a.closesAt ? [["Cierre definitivo", <DateTime key="c" iso={a.closesAt} />] as [string, ReactNode]] : []),
          ["Evaluación", evaluationText(a, t.scale)],
          ["Entregas tardías", latePolicyText(a.latePolicy, a.latePenaltyPct)],
          ...(!inPersonOnly
            ? ([
                ["Intentos", a.maxAttempts === 0 ? `${used} · ilimitados` : `${used} de ${a.maxAttempts}`],
                ["Formas de entrega", a.submissionModes.map((m) => MODE_LABELS[m]).join(", ")],
              ] as [string, ReactNode][])
            : []),
        ]}
      />
      {a.evaluation === "rubric" && a.rubric && (
        <div className="grid gap-2">
          <h2 className="text-sm font-bold">Rúbrica de evaluación</h2>
          <RubricTable criteria={a.rubric} />
        </div>
      )}
      <div className="grid gap-1">
        <h2 className="text-sm font-bold">Instrucciones</h2>
        <p className="whitespace-pre-line break-words text-sm">{a.instructions || "Sin instrucciones adicionales."}</p>
      </div>
      {(a.files.length > 0 || a.links.length > 0) && (
        <div className="grid gap-2">
          <h2 className="text-sm font-bold">Material de apoyo</h2>
          <DownloadList files={a.files} pathFor={(fileId) => `/api/v1/assignments/${a.id}/files/${fileId}/url`} />
          <LinkList links={a.links} />
        </div>
      )}
    </Card>
  );
}

function versionReceipt(v: Version, studentName: string, assignmentTitle: string): Receipt {
  return {
    receiptNumber: v.receiptNumber,
    versionNumber: v.number,
    submittedAt: v.submittedAt,
    late: v.late,
    studentName,
    assignmentTitle,
    files: v.files,
    links: v.links,
    hasText: v.text.trim().length > 0,
  };
}

/** Panel derecho: formulario de entrega, o la última versión con su comprobante e historial. */
function SubmissionPanel({ data, institution }: { data: StudentAssignment; institution: InstitutionSettings }) {
  const me = useMe().data;
  const [editing, setEditing] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const a = data.assignment;
  const submission = data.submission;
  const versions = [...(submission?.versions ?? [])].sort((x, y) => y.number - x.number);
  const latest = versions[0];
  const inPersonOnly = a.submissionModes.length === 1 && a.submissionModes[0] === "in_person";
  const decision = data.decision;
  const showForm = decision.allowed && (!latest || decision.revision || editing);
  const studentName = me?.fullName ?? "";

  const receiptDialog = <ReceiptDialog receipt={receipt} subject={a.course.subject} onClose={() => setReceipt(null)} />;

  if (inPersonOnly) {
    return (
      <Card className="grid gap-2">
        <CardTitle className="flex items-center gap-2">
          <MapPin className="size-5" aria-hidden="true" /> Actividad presencial
        </CardTitle>
        <p className="text-sm">No se entrega en línea: tu docente la evalúa en clase.</p>
      </Card>
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      {submission?.revision && data.status === "revision_requested" && !showForm && (
        <Notice tone="warning" title="Corrección solicitada">
          <p className="whitespace-pre-line">{submission.revision.instructions}</p>
          <p className="mt-1 text-xs">
            Nuevo plazo: <DateTime iso={submission.revision.dueAt} />
          </p>
        </Notice>
      )}

      {showForm && decision.allowed ? (
        <SubmissionForm
          // Se vuelve a montar con el borrador más reciente después de cada envío.
          key={latest?.number ?? 0}
          data={data}
          decision={decision}
          institution={institution}
          onSubmitted={(r) => {
            setEditing(false);
            setReceipt(r);
          }}
          onCancel={latest && !decision.revision ? () => setEditing(false) : undefined}
        />
      ) : latest ? (
        <Card className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Tu entrega</CardTitle>
            <StatusBadge status={data.status} />
          </div>
          <p className="text-sm text-muted-foreground">Versión {latest.number}</p>
          <VersionView version={latest} submissionId={submission?.id ?? ""} commentLabel="Tu comentario" />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReceipt(versionReceipt(latest, studentName, a.title))}>
              <ReceiptIcon aria-hidden="true" /> Ver comprobante
            </Button>
            {decision.allowed && (
              <Button onClick={() => setEditing(true)}>
                <RotateCcw aria-hidden="true" /> Enviar nueva versión
              </Button>
            )}
          </div>
          {!decision.allowed && data.status !== "graded" && (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {decision.message}
            </p>
          )}
        </Card>
      ) : (
        <Card className="grid gap-2">
          <CardTitle>Entrega</CardTitle>
          {!decision.allowed && <Notice tone={data.status === "overdue" ? "error" : "info"}>{decision.message}</Notice>}
        </Card>
      )}

      {versions.length > 0 && (
        <Card className="grid gap-3">
          <CardTitle>Historial de versiones ({versions.length})</CardTitle>
          <ul className="grid gap-1.5">
            {versions.map((v) => (
              <li
                key={v.number}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">
                    Versión {v.number}
                    {v.late ? " · tardía" : ""}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    <DateTime iso={v.submittedAt} /> · Folio <span className="font-mono">{v.receiptNumber}</span>
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setReceipt(versionReceipt(v, studentName, a.title))}>
                  <ReceiptIcon aria-hidden="true" /> Comprobante{" "}
                  <span className="sr-only">de la versión {v.number}</span>
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {receiptDialog}
    </div>
  );
}

/** Detalle del alumno con su entrega (beta app.js:582-632 y 748-850). */
export function StudentAssignmentPage() {
  const { assignmentId } = routeApi.useParams();
  const data = useMyAssignment(assignmentId);
  const institution = useInstitution();

  const back = (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/mis-actividades">
        <ArrowLeft aria-hidden="true" /> Actividades
      </Link>
    </Button>
  );
  const failed = data.isError ? data : institution.isError ? institution : null;
  if (failed) {
    return (
      <div className="grid gap-6">
        {back}
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      </div>
    );
  }
  if (!data.data || !institution.data) {
    return (
      <div className="grid gap-6">
        {back}
        <LoadingState />
      </div>
    );
  }
  const a = data.data.assignment;
  if (a.evaluation === "quiz") return <Navigate to="/mis-examenes/$examId" params={{ examId: a.id }} replace />;
  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader title={a.title} description={`${KIND_LABELS[a.kind]} · ${a.course.subject}`} />
      <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start">
        <AssignmentDetails data={data.data} />
        <div className="grid min-w-0 gap-4">
          <StudentGradeCard data={data.data} />
          <SubmissionPanel data={data.data} institution={institution.data} />
        </div>
      </div>
    </div>
  );
}
