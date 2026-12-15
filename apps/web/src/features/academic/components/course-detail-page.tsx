import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import type { CourseDetail } from "@zynex/contracts";
import { ArrowLeft, Loader2, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useUsers } from "@/features/admin-users/api/users-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { useCourse, useCourseMutations } from "../api/academic-api";
import { EnrollPanel } from "./enroll-panel";
import { StudentList } from "./student-list";

const routeApi = getRouteApi("/_app/clases/$courseId");

function TeacherSelector({ course }: { course: CourseDetail }) {
  const teachers = useUsers({ role: "teacher", status: "active", pageSize: 100 });
  const { changeTeacher } = useCourseMutations();
  const [teacherId, setTeacherId] = useState(course.teacher.id);
  const changed = teacherId !== course.teacher.id;

  return (
    <div className="grid gap-2">
      <Label htmlFor="course-teacher-change">Docente</Label>
      <div className="flex flex-wrap gap-2">
        <Select
          id="course-teacher-change"
          className="w-auto min-w-0 flex-1"
          value={teacherId}
          disabled={teachers.isPending}
          onChange={(e) => {
            changeTeacher.reset();
            setTeacherId(e.target.value);
          }}
        >
          {/* El docente actual siempre aparece, aunque esté inactivo. */}
          {!teachers.data?.items.some((u) => u.id === course.teacher.id) && (
            <option value={course.teacher.id}>
              {course.teacher.fullName} ({course.teacher.username})
            </option>
          )}
          {teachers.data?.items.map((u) => (
            <option key={u.id} value={u.id}>
              {u.fullName} ({u.username})
            </option>
          ))}
        </Select>
        <Button
          variant="outline"
          disabled={!changed || changeTeacher.isPending}
          onClick={() => changeTeacher.mutate({ id: course.id, teacherId })}
        >
          {changeTeacher.isPending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          Cambiar docente
        </Button>
      </div>
      {teachers.isError && <Notice tone="error">{errorMessage(teachers.error)}</Notice>}
      {changeTeacher.isError && <Notice tone="error">{errorMessage(changeTeacher.error)}</Notice>}
      {changeTeacher.isSuccess && !changed && <Notice tone="success">Docente actualizado.</Notice>}
    </div>
  );
}

export function CourseDetailPage() {
  const { courseId } = routeApi.useParams();
  const navigate = useNavigate();
  const t = useTerminology();
  const course = useCourse(courseId);
  const { remove, unenroll } = useCourseMutations();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removing, setRemoving] = useState<CourseDetail["students"][number] | null>(null);

  const back = (
    <Button asChild variant="ghost" size="sm" className="justify-self-start">
      <Link to="/clases">
        <ArrowLeft aria-hidden="true" /> Volver a clases
      </Link>
    </Button>
  );

  if (course.isPending) return <LoadingState />;
  if (course.isError)
    return (
      <div className="grid gap-4">
        {back}
        <ErrorState error={course.error} onRetry={() => void course.refetch()} />
      </div>
    );

  const c = course.data;
  return (
    <div className="grid grid-cols-1 gap-6">
      {back}
      <PageHeader
        title={`${c.subject.name} · ${c.group.name}`}
        description={`${t.group} ${c.group.name} · ${c.studentsCount} ${c.studentsCount === 1 ? "alumno" : "alumnos"}`}
        actions={
          <Button
            variant="outline"
            onClick={() => {
              remove.reset();
              setConfirmDelete(true);
            }}
          >
            <Trash2 aria-hidden="true" /> Borrar clase
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <Card className="grid gap-4">
          <TeacherSelector key={c.teacher.id} course={c} />
          <div>
            <CardTitle>Alumnos inscritos</CardTitle>
            <CardDescription>{c.students.length} en total</CardDescription>
          </div>
          <StudentList
            students={c.students}
            onRemove={(s) => {
              unenroll.reset();
              setRemoving(s);
            }}
          />
        </Card>
        <Card className="grid gap-3">
          <CardTitle>Inscribir alumnos</CardTitle>
          <EnrollPanel courseId={c.id} enrolledIds={new Set(c.students.map((s) => s.id))} />
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutate(c.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              void navigate({ to: "/clases" });
            },
          })
        }
        title={`¿Borrar la clase ${c.subject.name} · ${c.group.name}?`}
        confirmLabel="Borrar clase"
        destructive
        pending={remove.isPending}
        error={remove.error}
      >
        <p>Esta acción no se puede deshacer. Solo se puede borrar una clase sin alumnos inscritos.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() =>
          removing && unenroll.mutate({ id: c.id, studentId: removing.id }, { onSuccess: () => setRemoving(null) })
        }
        title="¿Dar de baja al alumno?"
        confirmLabel="Dar de baja"
        destructive
        pending={unenroll.isPending}
        error={unenroll.error}
      >
        <p>
          <strong>{removing?.fullName}</strong> ({removing?.username}) dejará de estar inscrito en {c.subject.name} ·{" "}
          {c.group.name}.
        </p>
      </ConfirmDialog>
    </div>
  );
}
