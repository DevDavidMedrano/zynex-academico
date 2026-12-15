import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import type { TeacherExamSummary } from "@zynex/contracts";
import { BarChart3, CalendarClock, CircleDot, FileEdit, GraduationCap, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useCourses } from "@/features/academic/api/academic-api";
import { DateTime } from "@/features/coursework/components/shared";
import { formatPoints } from "@/features/grading/lib/format";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useExamMutations, useTeacherExams } from "../api/exams-api";

const routeApi = getRouteApi("/_app/examenes");

/** Estado para mostrar (borrador, programado, abierto o cerrado); el acceso real lo decide el servidor. */
function ExamState({ exam, now }: { exam: TeacherExamSummary; now: number }) {
  if (exam.publication === "draft") {
    return (
      <Badge>
        <FileEdit className="size-3" aria-hidden="true" /> Borrador
      </Badge>
    );
  }
  if (!exam.visible) {
    return (
      <Badge tone="pending">
        <CalendarClock className="size-3" aria-hidden="true" /> Programado
      </Badge>
    );
  }
  if (Date.parse(exam.dueAt) <= now) {
    return (
      <Badge>
        <Lock className="size-3" aria-hidden="true" /> Cerrado
      </Badge>
    );
  }
  if (Date.parse(exam.availableFrom) > now) {
    return (
      <Badge tone="pending">
        <CalendarClock className="size-3" aria-hidden="true" /> Abre <DateTime iso={exam.availableFrom} />
      </Badge>
    );
  }
  return (
    <Badge tone="success">
      <CircleDot className="size-3" aria-hidden="true" /> Abierto
    </Badge>
  );
}

function ExamCard({ exam, now, onDelete }: { exam: TeacherExamSummary; now: number; onDelete: () => void }) {
  const t = useTerminology();
  const { recipients, submitted, inProgress, pending } = exam.counts;
  const pct = recipients ? Math.round((submitted / recipients) * 100) : 0;
  return (
    <Card className="grid min-w-0 content-start gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-bold break-words">{exam.title}</h2>
          <p className="text-sm text-muted-foreground">
            {exam.course.subject} · {t.group} {exam.course.group}
          </p>
        </div>
        <ExamState exam={exam} now={now} />
      </div>
      <p className="text-sm text-muted-foreground">
        Límite: <DateTime iso={exam.dueAt} /> · {exam.questions} {exam.questions === 1 ? "pregunta" : "preguntas"} ·{" "}
        {formatPoints(exam.maxPoints)} puntos
      </p>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-muted px-2 py-2">
          <dt className="text-xs text-muted-foreground">Presentaron</dt>
          <dd className="font-extrabold tabular-nums">
            {submitted}/{recipients}
          </dd>
        </div>
        <div className="rounded-md bg-muted px-2 py-2">
          <dt className="text-xs text-muted-foreground">En curso</dt>
          <dd className="font-extrabold tabular-nums">{inProgress}</dd>
        </div>
        <div className={pending ? "rounded-md bg-pending-soft px-2 py-2" : "rounded-md bg-muted px-2 py-2"}>
          <dt className="text-xs text-muted-foreground">Por revisar</dt>
          <dd className={pending ? "font-extrabold tabular-nums text-pending-strong" : "font-extrabold tabular-nums"}>
            {pending}
          </dd>
        </div>
      </dl>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Alumnos que presentaron"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-full bg-success" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDelete}>
          <Trash2 aria-hidden="true" /> Borrar <span className="sr-only">{exam.title}</span>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/examenes/$examId/resultados" params={{ examId: exam.id }}>
            <BarChart3 aria-hidden="true" /> Resultados <span className="sr-only">de {exam.title}</span>
          </Link>
        </Button>
        <Button asChild size="sm">
          <Link to="/examenes/$examId/editar" params={{ examId: exam.id }}>
            <Pencil aria-hidden="true" /> Editar <span className="sr-only">{exam.title}</span>
          </Link>
        </Button>
      </div>
    </Card>
  );
}

/** Exámenes del docente (beta app.js:2039-2063). */
export function TeacherExamsPage() {
  const t = useTerminology();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/examenes" });
  const courseId = search.courseId ?? "";
  const courses = useCourses();
  const exams = useTeacherExams(courseId);
  const { remove } = useExamMutations();
  const [target, setTarget] = useState<TeacherExamSummary | null>(null);
  const now = Date.now();
  const sorted = [...(exams.data ?? [])].sort((a, b) => Date.parse(b.dueAt) - Date.parse(a.dueAt));

  const close = () => {
    remove.reset();
    setTarget(null);
  };
  const newButton = (
    <Button asChild>
      <Link to="/examenes/nuevo" search={{ courseId: courseId || undefined }}>
        <Plus aria-hidden="true" /> Nuevo examen
      </Link>
    </Button>
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Exámenes"
        description="Crea exámenes en línea, revísalos y consulta sus resultados."
        actions={newButton}
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 flex-1 gap-1.5 sm:max-w-sm">
          <Label htmlFor="f-course">Clase</Label>
          <Select
            id="f-course"
            value={courseId}
            onChange={(e) => void navigate({ search: { courseId: e.target.value || undefined }, replace: true })}
          >
            <option value="">Todas las clases</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        {exams.data && (
          <p className="pb-2 text-sm text-muted-foreground" aria-live="polite">
            {sorted.length} {sorted.length === 1 ? "examen" : "exámenes"}
          </p>
        )}
      </div>

      {exams.isPending ? (
        <LoadingState />
      ) : exams.isError ? (
        <ErrorState error={exams.error} onRetry={() => void exams.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="size-6" aria-hidden="true" />}
          title={courseId ? "No hay exámenes en esta clase" : "Todavía no tienes exámenes en línea"}
          description="Crea uno con preguntas de opción, verdadero/falso o abiertas."
          action={newButton}
        />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="Exámenes">
          {sorted.map((exam) => (
            <li key={exam.id} className="grid min-w-0">
              <ExamCard exam={exam} now={now} onDelete={() => setTarget(exam)} />
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={target !== null}
        onClose={close}
        title="Borrar examen"
        confirmLabel="Borrar"
        destructive
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => target && remove.mutate(target.id, { onSuccess: close })}
      >
        <p>
          Se borrará «{target?.title}» con sus preguntas. Esta acción no se puede deshacer. Si algún alumno ya comenzó o
          presentó el examen, no se podrá borrar.
        </p>
      </ConfirmDialog>
    </div>
  );
}
