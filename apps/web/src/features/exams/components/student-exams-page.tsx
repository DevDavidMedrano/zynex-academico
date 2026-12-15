import { Link } from "@tanstack/react-router";
import type { StudentExamSummary } from "@zynex/contracts";
import { Ban, CalendarClock, ChevronRight, Eye, GraduationCap, PlayCircle, Repeat, Star, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { DateTime } from "@/features/coursework/components/shared";
import { formatRelative } from "@/features/coursework/lib/datetime";
import { useGradeFormat } from "@/features/grading/lib/format";
import { useMyExams } from "../api/exams-api";
import { attemptsText, STUDENT_GROUPS } from "../lib/labels";

function StateBadge({ exam }: { exam: StudentExamSummary }) {
  const fmt = useGradeFormat();
  switch (exam.state) {
    case "in_progress":
      return (
        <Badge tone="pending">
          <PlayCircle className="size-3" aria-hidden="true" /> En curso
        </Badge>
      );
    case "available":
      return (
        <Badge tone="pending">
          <Timer className="size-3" aria-hidden="true" /> Disponible
        </Badge>
      );
    case "upcoming":
      return (
        <Badge>
          <CalendarClock className="size-3" aria-hidden="true" /> Próximamente
        </Badge>
      );
    case "submitted":
      return exam.value === null ? (
        <Badge>
          <Eye className="size-3" aria-hidden="true" /> En revisión
        </Badge>
      ) : (
        <Badge tone={fmt.isFailing(exam.value) ? "danger" : "success"}>
          <Star className="size-3" aria-hidden="true" /> Nota: {fmt.withScale(exam.value)}
        </Badge>
      );
    case "overdue":
      return (
        <Badge tone="danger">
          <Ban className="size-3" aria-hidden="true" /> Vencido
        </Badge>
      );
    case "exempt":
      return (
        <Badge>
          <Ban className="size-3" aria-hidden="true" /> Exento
        </Badge>
      );
  }
}

function ExamRow({ exam }: { exam: StudentExamSummary }) {
  const open = exam.state === "available" || exam.state === "in_progress";
  return (
    <Link
      to="/mis-examenes/$examId"
      params={{ examId: exam.id }}
      className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm transition-colors hover:border-foreground"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-bold break-words">{exam.title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {exam.course.subject} ·{" "}
          {exam.state === "upcoming" ? (
            <>
              Abre <DateTime iso={exam.availableFrom} />
            </>
          ) : (
            <>
              Límite: <DateTime iso={exam.dueAt} />
              {open && <> · {formatRelative(exam.dueAt)}</>}
            </>
          )}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Timer className="size-3" aria-hidden="true" />
            {exam.durationMinutes ? `${exam.durationMinutes} min` : "Sin límite de tiempo"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Repeat className="size-3" aria-hidden="true" /> Intentos:{" "}
            {attemptsText(exam.attemptsUsed, exam.maxAttempts)}
          </span>
        </span>
        <span className="mt-1.5 flex sm:hidden">
          <StateBadge exam={exam} />
        </span>
      </span>
      <span className="hidden sm:flex">
        <StateBadge exam={exam} />
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

/** Exámenes del alumno agrupados por estado (beta app.js:2222-2251); el estado lo calcula el servidor. */
export function StudentExamsPage() {
  const exams = useMyExams();
  const all = [...(exams.data ?? [])].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const groups = STUDENT_GROUPS.map((g) => ({ ...g, items: all.filter((e) => g.states.includes(e.state)) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Exámenes" description="Tus exámenes en línea: preséntalos antes de la fecha límite." />
      {exams.isPending ? (
        <LoadingState />
      ) : exams.isError ? (
        <ErrorState error={exams.error} onRetry={() => void exams.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="size-6" aria-hidden="true" />}
          title="No tienes exámenes en línea por ahora"
        />
      ) : (
        groups.map((g) => (
          <section key={g.title} aria-labelledby={`g-${g.states[0]}`} className="grid gap-2">
            <h2 id={`g-${g.states[0]}`} className="flex items-center gap-2 text-lg font-bold">
              {g.title}
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold">{g.items.length}</span>
            </h2>
            <ul className="grid gap-2">
              {g.items.map((e) => (
                <li key={e.id}>
                  <ExamRow exam={e} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
