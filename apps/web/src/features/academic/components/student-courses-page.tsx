import { BookOpen, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useCourses } from "../api/academic-api";

/** «Mis materias» del alumno: las clases en las que está inscrito (lo filtra el servidor). */
export function StudentCoursesPage() {
  const t = useTerminology();
  const courses = useCourses();

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Mis materias" description="Materias en las que estás inscrito este ciclo." />
      {courses.isPending ? (
        <LoadingState />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
      ) : courses.data.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden="true" />}
          title="Aún no estás inscrito en ninguna materia"
          description="La dirección de tu escuela te inscribe en tus materias."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.data.map((c) => (
            <li key={c.id}>
              <Card className="grid h-full gap-1 border-t-4 border-t-primary">
                <span className="text-lg font-bold">{c.subject.name}</span>
                <span className="text-sm text-muted-foreground">
                  {t.group} {c.group.name}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-sm">
                  <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
                  <span className="sr-only">Docente:</span>
                  {c.teacher.fullName}
                </span>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
