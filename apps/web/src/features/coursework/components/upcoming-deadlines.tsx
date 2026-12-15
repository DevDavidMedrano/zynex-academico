import { Link } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useMyAssignments, useTeacherAssignments } from "../api/coursework-api";
import { formatRelative } from "../lib/datetime";
import { KIND_LABELS } from "../lib/labels";
import { DateTime, StatusBadge } from "./shared";

const MAX_ITEMS = 5;

function Frame({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="proximas" className="grid gap-3">
      <h2 id="proximas" className="flex items-center gap-2 text-lg font-bold">
        <CalendarClock className="size-5" aria-hidden="true" /> Próximas fechas límite
      </h2>
      {children}
    </section>
  );
}

const itemClass =
  "flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 last:border-b-0 hover:bg-muted";

/** Alumno: actividades pendientes o en corrección, la más urgente primero. */
export function StudentUpcomingDeadlines() {
  const q = useMyAssignments();
  const items = (q.data ?? [])
    .filter((a) => a.status === "pending" || a.status === "revision_requested")
    .sort((a, b) => Date.parse(a.effectiveDueAt) - Date.parse(b.effectiveDueAt))
    .slice(0, MAX_ITEMS);
  return (
    <Frame>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tienes actividades pendientes.</p>
      ) : (
        <Card className="p-0">
          <ul>
            {items.map((a) => (
              <li key={a.id}>
                <Link to="/mis-actividades/$assignmentId" params={{ assignmentId: a.id }} className={itemClass}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {a.course.subject} · <DateTime iso={a.effectiveDueAt} /> · {formatRelative(a.effectiveDueAt)}
                    </span>
                  </span>
                  <StatusBadge status={a.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Frame>
  );
}

/** Docente: actividades publicadas cuya fecha límite aún no llega. */
export function TeacherUpcomingDeadlines() {
  const q = useTeacherAssignments();
  const now = Date.now();
  const items = (q.data ?? [])
    .filter((a) => a.publication !== "draft" && Date.parse(a.dueAt) > now)
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
    .slice(0, MAX_ITEMS);
  return (
    <Frame>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay fechas límite próximas.</p>
      ) : (
        <Card className="p-0">
          <ul>
            {items.map((a) => (
              <li key={a.id}>
                <Link to="/actividades/$assignmentId" params={{ assignmentId: a.id }} className={itemClass}>
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {KIND_LABELS[a.kind]} · {a.course.subject} {a.course.group} · <DateTime iso={a.dueAt} />
                    </span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {a.counts.submitted}/{a.counts.recipients - a.counts.exempt} entregas
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Frame>
  );
}
