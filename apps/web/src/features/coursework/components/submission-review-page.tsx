import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { type Grade, RevisionBodySchema, type TeacherSubmission } from "@zynex/contracts";
import { ArrowLeft, ChevronLeft, ChevronRight, Inbox, Loader2, RotateCcw } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { GradePanel } from "@/features/grading/components/grade-panel";
import { useGradeFormat } from "@/features/grading/lib/format";
import { errorMessage } from "@/lib/api-client";
import { useGradingQueue } from "@/stores/grading-queue";
import { useAssignment, useRequestRevision, useRoster, useTeacherSubmission } from "../api/coursework-api";
import { endOfDayInDays, localInputToIso } from "../lib/datetime";
import { DateTime, useTimeZone } from "./shared";
import { VersionView } from "./version-view";

const routeApi = getRouteApi("/_app/entregas/$submissionId");

/** Solicitar corrección con instrucciones y nuevo plazo (por defecto: hoy + 3 días, 23:59 en la zona de la escuela). */
function RevisionDialog({
  submission,
  open,
  onClose,
}: {
  submission: TeacherSubmission;
  open: boolean;
  onClose: () => void;
}) {
  const tz = useTimeZone();
  const id = useId();
  const request = useRequestRevision(submission.id);
  const [instructions, setInstructions] = useState("");
  const [dueAt, setDueAt] = useState(() => endOfDayInDays(3, tz));
  const [errors, setErrors] = useState<{ instructions?: string; dueAt?: string }>({});
  const [done, setDone] = useState(false);

  const close = () => {
    request.reset();
    setErrors({});
    setDone(false);
    setDueAt(endOfDayInDays(3, tz));
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (request.isPending) return;
    const iso = localInputToIso(dueAt, tz);
    const nextErrors: typeof errors = {};
    if (!iso) nextErrors.dueAt = "Indica el nuevo plazo.";
    else if (Date.parse(iso) <= Date.now()) nextErrors.dueAt = "El nuevo plazo debe ser una fecha futura.";
    const parsed = RevisionBodySchema.safeParse({ instructions, dueAt: iso });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "instructions" && !nextErrors.instructions) nextErrors.instructions = issue.message;
      }
    }
    setErrors(nextErrors);
    if (!parsed.success || Object.keys(nextErrors).length > 0) return;
    request.mutate(parsed.data, {
      onSuccess: () => {
        setDone(true);
        setInstructions("");
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Solicitar corrección"
      description={`${submission.student.fullName} podrá enviar una nueva versión; las anteriores se conservan.`}
    >
      {done ? (
        <div className="grid gap-4">
          <Notice tone="success">Corrección solicitada. El alumno verá tus instrucciones y el nuevo plazo.</Notice>
          <div className="flex justify-end">
            <Button onClick={close}>Listo</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <FormField id={`${id}-instructions`} label="¿Qué debe corregir?" error={errors.instructions}>
            {(a11y) => (
              <Textarea
                {...a11y}
                rows={5}
                maxLength={5000}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            )}
          </FormField>
          <FormField
            id={`${id}-due`}
            label="Nuevo plazo"
            hint={`Zona horaria de la escuela (${tz}).`}
            error={errors.dueAt}
          >
            {(a11y) => (
              <Input {...a11y} type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            )}
          </FormField>
          {request.isError && <Notice tone="error">{errorMessage(request.error)}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={request.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={request.isPending}>
              {request.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw aria-hidden="true" />
              )}
              Solicitar corrección
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Cola de «anterior / siguiente»: la de la bandeja si esta entrega está en ella; si no, las entregas de la actividad. */
function useReviewQueue(submissionId: string, assignmentId: string | undefined) {
  const inboxQueue = useGradingQueue((s) => s.submissionIds);
  const fromInbox = inboxQueue.includes(submissionId);
  const roster = useRoster(assignmentId ?? "", { enabled: Boolean(assignmentId) && !fromInbox });
  const ids = fromInbox
    ? inboxQueue
    : (roster.data?.rows ?? []).flatMap((r) => (r.submissionId && r.versions > 0 ? [r.submissionId] : []));
  const index = ids.indexOf(submissionId);
  return {
    fromInbox,
    total: ids.length,
    position: index + 1,
    previous: index > 0 ? ids[index - 1] : undefined,
    next: index >= 0 ? ids[index + 1] : undefined,
  };
}

function QueueNav({ queue }: { queue: ReturnType<typeof useReviewQueue> }) {
  if (queue.position === 0 || queue.total < 2) return null;
  const disabled = "pointer-events-none opacity-50";
  return (
    <nav aria-label="Entregas de la lista" className="flex items-center gap-1">
      <Button asChild variant="outline" size="sm" className={queue.previous ? undefined : disabled}>
        {queue.previous ? (
          <Link to="/entregas/$submissionId" params={{ submissionId: queue.previous }}>
            <ChevronLeft aria-hidden="true" /> Anterior
          </Link>
        ) : (
          <span aria-disabled="true">
            <ChevronLeft aria-hidden="true" /> Anterior
          </span>
        )}
      </Button>
      <span className="px-2 text-sm font-semibold tabular-nums">
        {queue.position} de {queue.total}
      </span>
      <Button asChild variant="outline" size="sm" className={queue.next ? undefined : disabled}>
        {queue.next ? (
          <Link to="/entregas/$submissionId" params={{ submissionId: queue.next }}>
            Siguiente <ChevronRight aria-hidden="true" />
          </Link>
        ) : (
          <span aria-disabled="true">
            Siguiente <ChevronRight aria-hidden="true" />
          </span>
        )}
      </Button>
    </nav>
  );
}

function ReviewContent({ s, onPublished }: { s: TeacherSubmission; onPublished: (grade: Grade) => void }) {
  const assignment = useAssignment(s.assignmentId);
  const [selected, setSelected] = useState<string | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const versions = [...s.versions].sort((a, b) => b.number - a.number);
  const latest = versions[0];
  const current = versions.find((v) => String(v.number) === selected) ?? latest;
  const canRequestRevision = s.versions.length > 0 && s.status !== "revision_requested" && s.status !== "exempt";

  return (
    <>
      <PageHeader
        title={s.student.fullName}
        description={
          <>
            <span className="font-mono">{s.student.username}</span>
            {assignment.data && (
              <>
                {" "}
                · {assignment.data.title} · {assignment.data.course.subject}
              </>
            )}
          </>
        }
        actions={
          <Button variant="outline" onClick={() => setRevisionOpen(true)} disabled={!canRequestRevision}>
            <RotateCcw aria-hidden="true" /> Solicitar corrección
          </Button>
        }
      />

      {s.revision && s.status === "revision_requested" && (
        <Notice tone="warning" title="Corrección solicitada">
          <p className="whitespace-pre-line">{s.revision.instructions}</p>
          <p className="mt-1 text-xs">
            Nuevo plazo: <DateTime iso={s.revision.dueAt} />. La nota anterior sigue contando hasta que califiques la
            nueva versión.
          </p>
        </Notice>
      )}

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start">
        <Card className="grid min-w-0 gap-4">
          <div>
            <CardTitle>Entrega</CardTitle>
            <CardDescription>
              {s.versions.length === 1 ? "1 versión" : `${s.versions.length} versiones`}
              {latest && (
                <>
                  {" "}
                  · última: <DateTime iso={latest.submittedAt} />
                  {latest.late ? " · tardía" : ""} · Folio <span className="font-mono">{latest.receiptNumber}</span>
                </>
              )}
            </CardDescription>
          </div>
          {!current ? (
            <EmptyState
              icon={<Inbox className="size-6" aria-hidden="true" />}
              title="El alumno aún no envía ninguna versión"
            />
          ) : (
            <Tabs
              label="Versiones de la entrega"
              value={String(current.number)}
              onChange={setSelected}
              items={versions.map((v) => ({
                value: String(v.number),
                label: `Versión ${v.number}${v === latest ? " (última)" : ""}`,
              }))}
            >
              <VersionView version={current} submissionId={s.id} />
            </Tabs>
          )}
        </Card>

        <Card className="grid min-w-0 gap-4 xl:sticky xl:top-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Calificación</CardTitle>
            {assignment.data?.evaluation === "rubric" && (
              <Button asChild variant="link" size="sm" className="h-auto px-0">
                <Link to="/actividades/$assignmentId/editar" params={{ assignmentId: s.assignmentId }}>
                  Editar rúbrica
                </Link>
              </Button>
            )}
          </div>
          {s.status === "exempt" ? (
            <Notice>El alumno está exento de esta actividad: no se califica.</Notice>
          ) : assignment.isPending ? (
            <LoadingState className="py-6" />
          ) : assignment.isError ? (
            <ErrorState error={assignment.error} onRetry={() => void assignment.refetch()} />
          ) : (
            <GradePanel
              assignment={assignment.data}
              studentId={s.student.id}
              latestVersion={latest ? { number: latest.number, late: latest.late } : null}
              onPublished={onPublished}
            />
          )}
        </Card>
      </div>

      <RevisionDialog submission={s} open={revisionOpen} onClose={() => setRevisionOpen(false)} />
    </>
  );
}

/** Revisar y calificar una entrega (beta app.js:1065-1178), con anterior / siguiente sobre la lista de la bandeja. */
export function SubmissionReviewPage() {
  const { submissionId } = routeApi.useParams();
  const navigate = useNavigate();
  const submission = useTeacherSubmission(submissionId);
  const queue = useReviewQueue(submissionId, submission.data?.assignmentId);
  // El aviso de «publicada» se muestra solo en la entrega a la que se llegó al publicar (no al navegar después).
  const [flash, setFlash] = useState<{ text: string; forId: string } | null>(null);
  const fmt = useGradeFormat();

  const back = queue.fromInbox ? (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/evaluaciones">
        <ArrowLeft aria-hidden="true" /> Evaluaciones
      </Link>
    </Button>
  ) : (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      {submission.data ? (
        <Link to="/actividades/$assignmentId" params={{ assignmentId: submission.data.assignmentId }}>
          <ArrowLeft aria-hidden="true" /> Volver a la actividad
        </Link>
      ) : (
        <Link to="/actividades">
          <ArrowLeft aria-hidden="true" /> Actividades
        </Link>
      )}
    </Button>
  );

  // Al publicar se pasa a la siguiente entrega de la lista (como la beta); el aviso se conserva.
  const onPublished = (grade: Grade) => {
    const name = submission.data?.student.fullName ?? "";
    setFlash({ text: `Nota de ${name} publicada: ${fmt.withScale(grade.value)}.`, forId: queue.next ?? submissionId });
    if (queue.next) void navigate({ to: "/entregas/$submissionId", params: { submissionId: queue.next } });
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {back}
        <QueueNav queue={queue} />
      </div>
      <div aria-live="polite" className="empty:-mt-6">
        {flash?.forId === submissionId && (
          <Notice tone="success" className="items-start">
            <span className="flex flex-wrap items-center justify-between gap-2">
              {flash.text}
              <button type="button" className="text-xs font-semibold underline" onClick={() => setFlash(null)}>
                Ocultar aviso
              </button>
            </span>
          </Notice>
        )}
      </div>
      {submission.isPending ? (
        <LoadingState />
      ) : submission.isError ? (
        <ErrorState error={submission.error} onRetry={() => void submission.refetch()} />
      ) : (
        <ReviewContent key={submissionId} s={submission.data} onPublished={onPublished} />
      )}
    </div>
  );
}
