import { Link } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useCourses } from "../api/academic-api";

/** «Mis grupos» del docente: solo las clases que tiene asignadas (lo filtra el servidor). */
export function TeacherCoursesPage() {
  const t = useTerminology();
  const courses = useCourses();

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title={`Mis ${t.groups.toLowerCase()}`} description="Clases que tienes asignadas en este ciclo." />
      {courses.isPending ? (
        <LoadingState />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
      ) : courses.data.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" aria-hidden="true" />}
          title="Aún no tienes clases asignadas"
          description="La dirección de tu escuela te asigna las clases."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.data.map((c) => (
            <li key={c.id}>
              <Link
                to="/mis-grupos/$courseId"
                params={{ courseId: c.id }}
                className="group block h-full rounded-lg focus-visible:outline-3"
              >
                <Card className="flex h-full items-center justify-between gap-3 transition-colors group-hover:border-foreground">
                  <span className="min-w-0">
                    <span className="block text-lg font-bold">{c.subject.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t.group} {c.group.name} · {c.studentsCount} {c.studentsCount === 1 ? "alumno" : "alumnos"}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
