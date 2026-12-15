import { Link } from "@tanstack/react-router";
import type { StudentAssignmentSummary, StudentStatus } from "@zynex/contracts";
import { ChevronRight, ClipboardCheck, FileEdit } from "lucide-react";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { useCourses } from "@/features/academic/api/academic-api";
import { useMyAssignments } from "../api/coursework-api";
import { formatRelative } from "../lib/datetime";
import { KIND_LABELS } from "../lib/labels";
import { DateTime, StatusBadge } from "./shared";

type TabKey = "pending" | "submitted" | "revision" | "overdue" | "all";

/** Qué estados (calculados por el servidor) muestra cada pestaña. */
const TAB_STATUSES: Record<Exclude<TabKey, "all">, StudentStatus[]> = {
  pending: ["pending", "in_person"],
  submitted: ["submitted", "late", "in_review", "graded"],
  revision: ["revision_requested"],
  overdue: ["overdue"],
};
const TAB_LABELS: Record<TabKey, string> = {
  pending: "Pendientes",
  submitted: "Entregadas",
  revision: "En corrección",
  overdue: "Vencidas",
  all: "Todas",
};

const inTab = (a: StudentAssignmentSummary, tab: TabKey) => tab === "all" || TAB_STATUSES[tab].includes(a.status);

export function StudentAssignmentRow({ a }: { a: StudentAssignmentSummary }) {
  const urgent = a.status === "pending" || a.status === "revision_requested";
  return (
    <Link
      to="/mis-actividades/$assignmentId"
      params={{ assignmentId: a.id }}
      className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm transition-colors hover:border-foreground"
    >
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-bold">{a.title}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">{KIND_LABELS[a.kind]}</span>
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {a.course.subject} · <DateTime iso={a.effectiveDueAt} />
          {urgent && <> · {formatRelative(a.effectiveDueAt)}</>}
          {a.effectiveDueAt !== a.dueAt && <> · nuevo plazo</>}
        </span>
        {a.hasDraft && (
          <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-pending-strong">
            <FileEdit className="size-3" aria-hidden="true" /> Borrador guardado
          </span>
        )}
        <span className="mt-1.5 flex sm:hidden">
          <StatusBadge status={a.status} />
        </span>
      </span>
      <span className="hidden sm:flex">
        <StatusBadge status={a.status} />
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/** Actividades del alumno (beta app.js:567-632): lo más urgente primero. */
export function StudentAssignmentsPage() {
  const [courseId, setCourseId] = useState("");
  const [tab, setTab] = useState<TabKey>("pending");
  const courses = useCourses();
  const assignments = useMyAssignments(courseId);
  const all = [...(assignments.data ?? [])].sort((a, b) => Date.parse(a.effectiveDueAt) - Date.parse(b.effectiveDueAt));
  const visible = all.filter((a) => inTab(a, tab));
  const count = (key: TabKey) => all.filter((a) => inTab(a, key)).length;

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Actividades" description="Ordenadas por fecha límite: lo más urgente primero." />
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="f-subject">Materia</Label>
        <Select id="f-subject" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">Todas las materias</option>
          {courses.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.subject.name}
            </option>
          ))}
        </Select>
      </div>
      <Tabs
        label="Filtrar actividades por estado"
        value={tab}
        onChange={setTab}
        items={(Object.keys(TAB_LABELS) as TabKey[]).map((key) => ({
          value: key,
          label: assignments.data ? `${TAB_LABELS[key]} (${count(key)})` : TAB_LABELS[key],
        }))}
      >
        {assignments.isPending ? (
          <LoadingState />
        ) : assignments.isError ? (
          <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="size-6" aria-hidden="true" />}
            title={tab === "pending" ? "No tienes actividades pendientes" : "No hay actividades en este filtro"}
          />
        ) : (
          <ul className="grid gap-2" aria-label={TAB_LABELS[tab]}>
            {visible.map((a) => (
              <li key={a.id}>
                <StudentAssignmentRow a={a} />
              </li>
            ))}
          </ul>
        )}
      </Tabs>
    </div>
  );
}
