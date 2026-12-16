import { CalendarDays, List } from "lucide-react";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Tabs } from "@/components/ui/tabs";
import { useCourses } from "@/features/academic/api/academic-api";
import { useMe } from "@/features/auth/api/auth-api";
import { useTimeZone } from "@/features/coursework/components/shared";
import { todayInZone } from "@/features/coursework/lib/datetime";
import { useInstitution } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { monthOf } from "../lib/calendar";
import { AgendaView } from "./agenda-view";
import { type CalendarEvent, useStudentEvents, useTeacherEvents } from "./calendar-events";
import { MonthView } from "./month-view";

type View = "month" | "list";

/** En pantallas angostas la lista se lee mejor; en escritorio se abre el mes (como la beta). */
const initialView = (): View =>
  typeof window !== "undefined" && window.matchMedia("(min-width: 640px)").matches ? "month" : "list";

function CalendarBody({
  audience,
  events,
  query,
}: {
  audience: "teacher" | "student";
  events: CalendarEvent[];
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };
}) {
  const tz = useTimeZone();
  const today = todayInZone(tz);
  const [view, setView] = useState<View>(initialView);
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState(today);

  return (
    <Tabs
      label="Vista del calendario"
      value={view}
      onChange={setView}
      items={[
        {
          value: "month",
          label: (
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden="true" /> Mes
            </span>
          ),
        },
        {
          value: "list",
          label: (
            <span className="flex items-center gap-1.5">
              <List className="size-4" aria-hidden="true" /> Lista por fechas
            </span>
          ),
        },
      ]}
    >
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : view === "month" ? (
        <MonthView
          events={events}
          today={today}
          month={month}
          selected={selected}
          onMonthChange={setMonth}
          onSelect={setSelected}
        />
      ) : (
        <AgendaView events={events} today={today} audience={audience} />
      )}
    </Tabs>
  );
}

function StudentCalendar({ courseId }: { courseId: string }) {
  const { query, events } = useStudentEvents(courseId);
  return <CalendarBody audience="student" events={events} query={query} />;
}

function TeacherCalendar({ courseId }: { courseId: string }) {
  const t = useTerminology();
  const { query, events } = useTeacherEvents(courseId, t.group);
  return <CalendarBody audience="teacher" events={events} query={query} />;
}

/** Calendario del alumno y del docente (beta app.js:427-459, 657-659 y 1248-1253), en la zona horaria de la escuela. */
export function CalendarPage() {
  const me = useMe().data;
  const t = useTerminology();
  const institution = useInstitution();
  const courses = useCourses();
  const [courseId, setCourseId] = useState("");

  // La zona horaria de la escuela define qué día es «hoy»: se espera a tenerla.
  if (institution.isPending) return <LoadingState />;
  if (institution.isError) return <ErrorState error={institution.error} onRetry={() => void institution.refetch()} />;
  if (!me || (me.role !== "teacher" && me.role !== "student")) return null;
  const isTeacher = me.role === "teacher";

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Calendario"
        description={
          isTeacher
            ? "Fechas límite de tus clases (publicadas y programadas)."
            : "Tus fechas de entrega, exámenes y actividades."
        }
      />
      <div className="grid gap-1.5 sm:max-w-sm">
        <Label htmlFor="cal-course">{isTeacher ? "Clase" : "Materia"}</Label>
        <Select id="cal-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">{isTeacher ? "Todas las clases" : "Todas las materias"}</option>
          {courses.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {isTeacher ? `${c.subject.name} · ${t.group} ${c.group.name}` : c.subject.name}
            </option>
          ))}
        </Select>
      </div>
      {isTeacher ? <TeacherCalendar courseId={courseId} /> : <StudentCalendar courseId={courseId} />}
    </div>
  );
}
