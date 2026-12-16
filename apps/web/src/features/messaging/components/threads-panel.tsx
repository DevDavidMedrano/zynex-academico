import { Link, useNavigate } from "@tanstack/react-router";
import type { Role, ThreadSummary } from "@zynex/contracts";
import { ChevronRight, MessageSquare, MessageSquarePlus } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useCourse, useCourses } from "@/features/academic/api/academic-api";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatDateTime, formatRelative } from "@/features/coursework/lib/datetime";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useThreads } from "../api/messaging-api";

/** Alumnos activos de la clase elegida (se monta solo con una clase, para no consultar sin id). */
function StudentSelect({
  courseId,
  value,
  onChange,
}: {
  courseId: string;
  value: string;
  onChange: (studentId: string) => void;
}) {
  const course = useCourse(courseId);
  const students = course.data?.students.filter((s) => s.active) ?? [];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="nc-student">Alumno</Label>
      <Select
        id="nc-student"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={course.isPending || students.length === 0}
        required
      >
        <option value="">
          {course.isPending ? "Cargando alumnos…" : students.length === 0 ? "Sin alumnos inscritos" : "Elige un alumno"}
        </option>
        {students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.fullName} ({s.username})
          </option>
        ))}
      </Select>
      {course.isError && (
        <p role="alert" className="text-xs font-semibold text-destructive-strong">
          No se pudo cargar la lista de alumnos. {errorMessage(course.error)}
        </p>
      )}
    </div>
  );
}

/** El docente elige clase y alumno; la conversación se abre (vacía) en su propia pantalla. */
function NewConversationDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTerminology();
  const navigate = useNavigate();
  const courses = useCourses();
  const [courseId, setCourseId] = useState("");
  const [studentId, setStudentId] = useState("");
  const selectedCourse = courseId || courses.data?.[0]?.id || "";

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !studentId) return;
    onClose();
    void navigate({ to: "/mensajes/$courseId/$studentId", params: { courseId: selectedCourse, studentId } });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nueva conversación"
      description="Solo puedes escribir a alumnos de tus clases."
    >
      {courses.isPending ? (
        <LoadingState />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
      ) : courses.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aún no tienes clases asignadas.</p>
      ) : (
        <form onSubmit={onSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="nc-course">Clase</Label>
            <Select
              id="nc-course"
              value={selectedCourse}
              onChange={(e) => {
                setCourseId(e.target.value);
                setStudentId("");
              }}
            >
              {courses.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.subject.name} · {t.group} {c.group.name}
                </option>
              ))}
            </Select>
          </div>
          <StudentSelect key={selectedCourse} courseId={selectedCourse} value={studentId} onChange={setStudentId} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!studentId}>
              Abrir conversación
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function ThreadItem({ thread, role }: { thread: ThreadSummary; role: Role }) {
  const t = useTerminology();
  const tz = useTimeZone();
  const title = role === "teacher" ? thread.student.fullName : thread.course.subject;
  const subtitle =
    role === "teacher"
      ? `${thread.course.subject} · ${t.group} ${thread.course.group}`
      : `${thread.teacher.fullName} · ${t.group} ${thread.course.group}`;
  const last = thread.lastMessage;
  return (
    <li>
      <Link
        to="/mensajes/$courseId/$studentId"
        params={{ courseId: thread.course.id, studentId: thread.student.id }}
        className={cn("flex items-center gap-3 px-4 py-3 hover:bg-muted", thread.unread > 0 && "bg-primary-soft/60")}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("min-w-0 break-words", thread.unread > 0 ? "font-bold" : "font-semibold")}>
              {title}
            </span>
            {thread.unread > 0 && (
              <Badge tone="pending" className="px-2 py-0">
                {thread.unread === 1 ? "1 sin leer" : `${thread.unread} sin leer`}
              </Badge>
            )}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
          <span className="mt-0.5 block truncate text-sm">
            {last ? (
              <>
                {last.fromMe && <span className="text-muted-foreground">Tú: </span>}
                {last.body}
              </>
            ) : (
              <span className="text-muted-foreground">Sin mensajes todavía</span>
            )}
          </span>
        </span>
        {last && (
          <time
            dateTime={last.createdAt}
            title={formatDateTime(last.createdAt, tz)}
            className="shrink-0 self-start text-xs text-muted-foreground"
          >
            {formatRelative(last.createdAt)}
          </time>
        )}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** Conversaciones docente ↔ alumno (beta app.js:675-689 y 1288-1312). */
export function ThreadsPanel({ role }: { role: Role }) {
  const threads = useThreads();
  const [creating, setCreating] = useState(false);

  return (
    <section aria-labelledby="th-title" className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="th-title" className="text-lg font-bold">
          {role === "teacher" ? "Mensajes con alumnos" : "Mensajes con tus docentes"}
        </h2>
        {role === "teacher" && (
          <Button onClick={() => setCreating(true)}>
            <MessageSquarePlus aria-hidden="true" /> Nueva conversación
          </Button>
        )}
      </div>
      {threads.isPending ? (
        <LoadingState />
      ) : threads.isError ? (
        <ErrorState error={threads.error} onRetry={() => void threads.refetch()} />
      ) : threads.data.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="size-6" aria-hidden="true" />}
          title="Sin conversaciones"
          description={
            role === "teacher"
              ? "Inicia una con «Nueva conversación» o espera a que un alumno te escriba."
              : "Cuando estés inscrito en materias podrás escribir a tus docentes."
          }
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {threads.data.map((th) => (
            <ThreadItem key={`${th.course.id}|${th.student.id}`} thread={th} role={role} />
          ))}
        </ul>
      )}
      {role === "teacher" && creating && <NewConversationDialog open onClose={() => setCreating(false)} />}
    </section>
  );
}
