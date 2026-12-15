import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import type { InboxRow } from "@zynex/contracts";
import { AlarmClock, ChevronRight, ClipboardCheck, Send } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { useCourses } from "@/features/academic/api/academic-api";
import { useTeacherAssignments } from "@/features/coursework/api/coursework-api";
import { DateTime } from "@/features/coursework/components/shared";
import { useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useGradingQueue } from "@/stores/grading-queue";
import { type InboxFilters, type InboxStatus, useInbox, usePublishGrades } from "../api/grading-api";
import { useGradeFormat } from "../lib/format";
import { GradeStatusBadge } from "./grade-panel";

const routeApi = getRouteApi("/_app/evaluaciones");

export const INBOX_STATUS_LABELS: Record<InboxStatus, string> = {
  to_grade: "Por calificar",
  draft: "Notas en borrador",
  revision: "En corrección",
  graded: "Calificadas",
  all: "Todos",
};

const SUBMISSION_STATUS_LABELS: Record<string, string> = {
  submitted: "Entregada",
  in_review: "En revisión",
  revision_requested: "En corrección",
  graded: "Calificada",
};

const ITEM_CLASS = "flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 hover:border-foreground";

/** Los exámenes en línea se revisan desde sus resultados (pregunta por pregunta), no desde la entrega. */
function InboxLink({ row, onOpen, children }: { row: InboxRow; onOpen: () => void; children: React.ReactNode }) {
  if (row.isQuiz) {
    return (
      <Link to="/examenes/$examId/resultados" params={{ examId: row.assignment.id }} className={ITEM_CLASS}>
        {children}
      </Link>
    );
  }
  return (
    <Link
      to="/entregas/$submissionId"
      params={{ submissionId: row.submissionId }}
      onClick={onOpen}
      className={ITEM_CLASS}
    >
      {children}
    </Link>
  );
}

function InboxItem({ row, onOpen }: { row: InboxRow; onOpen: () => void }) {
  const fmt = useGradeFormat();
  return (
    <li>
      <InboxLink row={row} onOpen={onOpen}>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{row.student.fullName}</span>
          <span className="block text-sm text-muted-foreground">
            {row.assignment.title} · {row.assignment.courseLabel}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <DateTime iso={row.lastSubmittedAt} />
            {row.version > 1 && <span>· Versión {row.version}</span>}
            {row.late && (
              <Badge tone="pending">
                <AlarmClock className="size-3" aria-hidden="true" /> Tardía
              </Badge>
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 text-right">
          {row.grade ? (
            <>
              <b className="tabular-nums">{fmt.withScale(row.grade.value)}</b>
              <GradeStatusBadge grade={row.grade} />
            </>
          ) : (
            <Badge>{SUBMISSION_STATUS_LABELS[row.submissionStatus] ?? "Entregada"}</Badge>
          )}
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </InboxLink>
    </li>
  );
}

/** Bandeja «Evaluaciones» del docente (beta app.js:1035-1063): filtros, cola de calificación y publicación en lote. */
export function GradingInboxPage() {
  const t = useTerminology();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/evaluaciones" });
  const courses = useCourses();
  const terms = useTerms();
  const assignments = useTeacherAssignments(search.courseId ?? "");
  const setQueue = useGradingQueue((s) => s.setQueue);
  const [q, setQ] = useState(search.q ?? "");
  const debouncedQ = useDebouncedValue(q.trim());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [published, setPublished] = useState<number | null>(null);
  const publish = usePublishGrades();

  const filters: InboxFilters = {
    courseId: search.courseId,
    assignmentId: search.assignmentId,
    termId: search.termId,
    status: search.status ?? "to_grade",
    // La búsqueda vive en el estado local (con espera al teclear); el resto de filtros, en la URL.
    q: debouncedQ || undefined,
    order: search.order ?? "oldest",
  };
  const inbox = useInbox(filters);
  // Las notas en borrador se publican en lote con los mismos filtros, sin importar la pestaña (beta app.js:1043).
  const drafts = useInbox({ ...filters, status: "draft" });
  const draftIds = (drafts.data?.rows ?? []).flatMap((r) =>
    r.grade && !r.grade.published && !r.grade.needsReview ? [r.grade.id] : [],
  );

  type Patch = Partial<Omit<InboxFilters, "status" | "order">> & { status?: InboxStatus; order?: "oldest" | "newest" };
  const setFilter = (patch: Patch) =>
    void navigate({
      search: (prev) => {
        const next = { ...prev, ...patch };
        return {
          courseId: next.courseId || undefined,
          assignmentId: next.assignmentId || undefined,
          termId: next.termId || undefined,
          status: next.status && next.status !== "to_grade" ? next.status : undefined,
          q: next.q || undefined,
          order: next.order === "newest" ? "newest" : undefined,
        };
      },
      replace: true,
    });

  const rows = inbox.data?.rows ?? [];
  const assignmentOptions = (assignments.data ?? []).filter((a) => a.visible);
  const status = filters.status;

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Evaluaciones"
        description="Bandeja de entregas: revisa, califica con rúbrica, solicita correcciones y publica."
        actions={
          draftIds.length > 0 && (
            <Button
              onClick={() => {
                publish.reset();
                setPublished(null);
                setConfirmOpen(true);
              }}
            >
              <Send aria-hidden="true" /> Publicar {draftIds.length} {draftIds.length === 1 ? "nota" : "notas"}
            </Button>
          )
        }
      />

      <div aria-live="polite" className="empty:-mt-6">
        {published !== null && (
          <Notice tone="success">
            {published === 1 ? "Se publicó 1 nota." : `Se publicaron ${published} notas.`} Los alumnos ya pueden verlas.
          </Notice>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <div className="grid gap-1.5">
          <Label htmlFor="inbox-course">Clase</Label>
          <Select
            id="inbox-course"
            value={search.courseId ?? ""}
            onChange={(e) => setFilter({ courseId: e.target.value, assignmentId: "" })}
          >
            <option value="">Todas mis clases</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inbox-assignment">Actividad</Label>
          <Select
            id="inbox-assignment"
            value={search.assignmentId ?? ""}
            onChange={(e) => setFilter({ assignmentId: e.target.value })}
          >
            <option value="">Todas las actividades</option>
            {assignmentOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
                {search.courseId ? "" : ` · ${a.course.subject} ${a.course.group}`}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inbox-term">{t.term}</Label>
          <Select id="inbox-term" value={search.termId ?? ""} onChange={(e) => setFilter({ termId: e.target.value })}>
            <option value="">Todos los {t.terms.toLowerCase()}</option>
            {terms.data?.map((term) => (
              <option key={term.id} value={term.id}>
                {term.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inbox-q">Buscar alumno</Label>
          <Input
            id="inbox-q"
            type="search"
            value={q}
            maxLength={60}
            placeholder="Nombre o matrícula"
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inbox-order">Orden</Label>
          <Select
            id="inbox-order"
            value={filters.order}
            onChange={(e) => setFilter({ order: e.target.value === "newest" ? "newest" : "oldest" })}
          >
            <option value="oldest">Más antiguas primero</option>
            <option value="newest">Más recientes primero</option>
          </Select>
        </div>
      </div>

      <Tabs
        label="Estado de las entregas"
        value={status}
        onChange={(value) => setFilter({ status: value })}
        items={(Object.keys(INBOX_STATUS_LABELS) as InboxStatus[]).map((value) => ({
          value,
          label: INBOX_STATUS_LABELS[value],
        }))}
      >
        {inbox.isPending ? (
          <LoadingState />
        ) : inbox.isError ? (
          <ErrorState error={inbox.error} onRetry={() => void inbox.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="size-6" aria-hidden="true" />}
            title="No hay entregas con estos filtros"
            description={
              status === "to_grade" ? "Cuando tus alumnos entreguen, aparecerán aquí para calificarlas." : undefined
            }
          />
        ) : (
          <div className="grid gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {rows.length === 1 ? "1 entrega" : `${rows.length} entregas`}. Al abrir una, puedes pasar a la anterior o
              la siguiente de esta lista.
            </p>
            <ul className="grid gap-2">
              {rows.map((r) => (
                <InboxItem
                  key={r.submissionId}
                  row={r}
                  onOpen={() => setQueue(rows.filter((x) => !x.isQuiz).map((x) => x.submissionId))}
                />
              ))}
            </ul>
          </div>
        )}
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Publicar notas en lote"
        confirmLabel={`Publicar ${draftIds.length} ${draftIds.length === 1 ? "nota" : "notas"}`}
        pending={publish.isPending}
        error={publish.error}
        onConfirm={() =>
          publish.mutate(draftIds, {
            onSuccess: (r) => {
              setPublished(r.published);
              setConfirmOpen(false);
            },
          })
        }
      >
        <p>
          {draftIds.length === 1 ? "Se publicará " : "Se publicarán "}
          <b>{draftIds.length}</b> {draftIds.length === 1 ? "nota en borrador" : "notas en borrador"} de esta lista (con
          los filtros actuales). Los alumnos podrán verlas.
        </p>
        <p className="text-muted-foreground">
          Las notas que requieren revisión por un cambio de rúbrica no se publican.
        </p>
      </ConfirmDialog>
    </div>
  );
}
