import { Link } from "@tanstack/react-router";
import type { StudentStatus } from "@zynex/contracts";
import type { ReactNode } from "react";
import { useMyAssignments, useTeacherAssignments } from "@/features/coursework/api/coursework-api";
import { StatusBadge, useTimeZone } from "@/features/coursework/components/shared";
import { AssignmentProgress } from "@/features/coursework/components/teacher-assignments-page";
import { KIND_LABELS } from "@/features/coursework/lib/labels";
import { useMyExams } from "@/features/exams/api/exams-api";
import { dayKey } from "../lib/calendar";

type Target = "teacher-assignment" | "teacher-exam" | "student-assignment" | "student-exam";

export interface CalendarEvent {
  id: string;
  title: string;
  kind: string;
  /** Instante de la fecha límite que se muestra (alumno: plazo vigente, incluso el nuevo de una corrección). */
  dueAt: string;
  /** Día en la zona de la escuela. */
  day: string;
  course: string;
  /** Ya entregada o calificada (alumno); va en la sección plegada de la lista. */
  done: boolean;
  /** El alumno tiene un nuevo plazo por corrección. */
  newDeadline: boolean;
  status: ReactNode;
  target: Target;
}

/** Enlace a la actividad o examen del evento (rutas tipadas). */
export function EventLink({
  event,
  className,
  children,
  tabIndex,
  title,
}: {
  event: CalendarEvent;
  className?: string;
  children: ReactNode;
  tabIndex?: number;
  title?: string;
}) {
  const common = { className, tabIndex, title };
  switch (event.target) {
    case "teacher-exam":
      return (
        <Link to="/examenes/$examId/resultados" params={{ examId: event.id }} {...common}>
          {children}
        </Link>
      );
    case "student-exam":
      return (
        <Link to="/mis-examenes/$examId" params={{ examId: event.id }} {...common}>
          {children}
        </Link>
      );
    case "student-assignment":
      return (
        <Link to="/mis-actividades/$assignmentId" params={{ assignmentId: event.id }} {...common}>
          {children}
        </Link>
      );
    default:
      return (
        <Link to="/actividades/$assignmentId" params={{ assignmentId: event.id }} {...common}>
          {children}
        </Link>
      );
  }
}

/** Estados del alumno que ya no requieren acción (beta `HECHO`). */
const DONE: StudentStatus[] = ["submitted", "late", "in_review", "graded", "exempt"];

/** Fechas del alumno: sus actividades y exámenes con el plazo vigente y su estado (calculado por el servidor). */
export function useStudentEvents(courseId: string) {
  const tz = useTimeZone();
  const assignments = useMyAssignments(courseId);
  // Solo sirve para enlazar directo al examen; si falla, la actividad redirige al examen igualmente.
  const exams = useMyExams();
  const examIds = new Set((exams.data ?? []).map((e) => e.id));
  const events: CalendarEvent[] = (assignments.data ?? []).map((a) => ({
    id: a.id,
    title: a.title,
    kind: KIND_LABELS[a.kind],
    dueAt: a.effectiveDueAt,
    day: dayKey(a.effectiveDueAt, tz),
    course: a.course.subject,
    done: DONE.includes(a.status),
    newDeadline: a.effectiveDueAt !== a.dueAt,
    status: <StatusBadge status={a.status} />,
    target: examIds.has(a.id) ? "student-exam" : "student-assignment",
  }));
  return { query: assignments, events };
}

/** Fechas del docente: actividades y exámenes publicados o programados (sin borradores). */
export function useTeacherEvents(courseId: string, groupWord: string) {
  const tz = useTimeZone();
  const assignments = useTeacherAssignments(courseId);
  const events: CalendarEvent[] = (assignments.data ?? [])
    .filter((a) => a.publication !== "draft")
    .map((a) => ({
      id: a.id,
      title: a.title,
      kind: KIND_LABELS[a.kind],
      dueAt: a.dueAt,
      day: dayKey(a.dueAt, tz),
      course: `${a.course.subject} · ${groupWord} ${a.course.group}`,
      done: false,
      newDeadline: false,
      status: <AssignmentProgress a={a} />,
      target: a.evaluation === "quiz" ? "teacher-exam" : "teacher-assignment",
    }));
  return { query: assignments, events };
}
