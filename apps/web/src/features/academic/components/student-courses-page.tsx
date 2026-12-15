import { BookOpen, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useMyGrades } from "@/features/grading/api/grading-api";
import { useGradeFormat } from "@/features/grading/lib/format";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { cn } from "@/lib/utils";
import { useCourses } from "../api/academic-api";

/** «Mis materias» del alumno: las clases en las que está inscrito (lo filtra el servidor). */
export function StudentCoursesPage() {
  const t = useTerminology();
  const courses = useCourses();
  const fmt = useGradeFormat();
  const currentTermId = useInstitution().data?.currentTermId ?? null;
  const termName = useTerms().data?.find((x) => x.id === currentTermId)?.name;
  // Calificación del periodo actual (solo notas publicadas); si no carga, la tarjeta se muestra sin ella.
  const grades = useMyGrades(currentTermId ?? "", { enabled: currentTermId !== null });
  const finalOf = (courseId: string) => grades.data?.courses.find((g) => g.course.id === courseId)?.final ?? null;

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
                {grades.data && (
                  <span className="mt-2 flex items-baseline justify-between gap-2 border-t border-border pt-2 text-sm">
                    <span className="text-muted-foreground">Calificación{termName ? ` · ${termName}` : ""}</span>
                    <b className={cn("tabular-nums", fmt.isFailing(finalOf(c.id)) && "text-destructive-strong")}>
                      {fmt.withScale(finalOf(c.id))}
                      {fmt.isFailing(finalOf(c.id)) && (
                        <span className="sr-only"> (por debajo del mínimo aprobatorio)</span>
                      )}
                    </b>
                  </span>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
