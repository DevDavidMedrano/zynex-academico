import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import type { TeacherAssignmentSummary } from "@zynex/contracts";
import { BookOpen, CalendarClock, ChevronRight, FileEdit, MapPin, Plus, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useCourses } from "@/features/academic/api/academic-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { type PublicationFilter, useTeacherAssignments } from "../api/coursework-api";
import { KIND_LABELS } from "../lib/labels";
import { DateTime } from "./shared";

const routeApi = getRouteApi("/_app/actividades");

/** Distintivo de la fila: borrador, programada, presencial o avance de entregas. */
export function AssignmentProgress({ a }: { a: TeacherAssignmentSummary }) {
  if (a.publication === "draft") {
    return (
      <Badge>
        <FileEdit className="size-3" aria-hidden="true" /> Borrador
      </Badge>
    );
  }
  if (!a.visible && a.publication === "scheduled" && a.publishAt) {
    return (
      <Badge tone="pending">
        <CalendarClock className="size-3" aria-hidden="true" /> Programada · <DateTime iso={a.publishAt} />
      </Badge>
    );
  }
  if (a.submissionModes.length === 1 && a.submissionModes[0] === "in_person") {
    return (
      <Badge>
        <MapPin className="size-3" aria-hidden="true" /> Presencial
      </Badge>
    );
  }
  const expected = a.counts.recipients - a.counts.exempt;
  const done = a.counts.submitted >= expected && expected > 0;
  return (
    <Badge tone={done ? "success" : "neutral"}>
      <Send className="size-3" aria-hidden="true" /> {a.counts.submitted}/{expected} entregas
    </Badge>
  );
}

export function TeacherAssignmentsPage() {
  const t = useTerminology();
  const search = routeApi.useSearch();
  const navigate = useNavigate({ from: "/actividades" });
  const courseId = search.courseId ?? "";
  const publication: PublicationFilter = search.publication ?? "";
  const courses = useCourses();
  const assignments = useTeacherAssignments(courseId, publication);
  const sorted = [...(assignments.data ?? [])].sort((a, b) => Date.parse(b.dueAt) - Date.parse(a.dueAt));

  const setFilter = (patch: { courseId?: string; publication?: PublicationFilter }) =>
    void navigate({
      search: (prev) => {
        const next = { ...prev, ...patch };
        return {
          courseId: next.courseId || undefined,
          publication: next.publication || undefined,
        };
      },
      replace: true,
    });

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Actividades"
        description="Creación, programación y seguimiento de entregas."
        actions={
          <Button asChild>
            <Link to="/actividades/nueva" search={{ courseId: courseId || undefined }}>
              <Plus aria-hidden="true" /> Nueva actividad
            </Link>
          </Button>
        }
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <div className="grid gap-1.5">
          <Label htmlFor="f-course">Clase</Label>
          <Select id="f-course" value={courseId} onChange={(e) => setFilter({ courseId: e.target.value })}>
            <option value="">Todas las clases</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.subject.name} · {t.group} {c.group.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="f-publication">Publicación</Label>
          <Select
            id="f-publication"
            value={publication}
            onChange={(e) => setFilter({ publication: e.target.value as PublicationFilter })}
          >
            <option value="">Todas</option>
            <option value="published">Publicadas</option>
            <option value="scheduled">Programadas</option>
            <option value="draft">Borradores</option>
          </Select>
        </div>
      </div>

      {assignments.isPending ? (
        <LoadingState />
      ) : assignments.isError ? (
        <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden="true" />}
          title={courseId || publication ? "No hay actividades con estos filtros" : "Aún no tienes actividades"}
          description="Crea una actividad para que tus alumnos la vean y entreguen."
          action={
            <Button asChild>
              <Link to="/actividades/nueva" search={{ courseId: courseId || undefined }}>
                <Plus aria-hidden="true" /> Nueva actividad
              </Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-2" aria-label="Actividades">
          {sorted.map((a) => (
            <li key={a.id}>
              <Link
                // Un examen en línea abre sus resultados (se edita en «Exámenes»).
                to={a.evaluation === "quiz" ? "/examenes/$examId/resultados" : "/actividades/$assignmentId"}
                params={{ assignmentId: a.id, examId: a.id }}
                className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm transition-colors hover:border-foreground"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold">{a.title}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">{KIND_LABELS[a.kind]}</span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {a.course.subject} · {t.group} {a.course.group} · Límite: <DateTime iso={a.dueAt} />
                  </span>
                  <span className="mt-1.5 flex sm:hidden">
                    <AssignmentProgress a={a} />
                  </span>
                </span>
                <span className="hidden sm:flex">
                  <AssignmentProgress a={a} />
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
