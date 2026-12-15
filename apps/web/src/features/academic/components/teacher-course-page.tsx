import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useCourse } from "../api/academic-api";
import { StudentList } from "./student-list";

const routeApi = getRouteApi("/_app/mis-grupos/$courseId");

export function TeacherCoursePage() {
  const { courseId } = routeApi.useParams();
  const t = useTerminology();
  const course = useCourse(courseId);

  return (
    <div className="grid grid-cols-1 gap-6">
      <Button asChild variant="ghost" size="sm" className="justify-self-start">
        <Link to="/mis-grupos">
          <ArrowLeft aria-hidden="true" /> Volver a mis {t.groups.toLowerCase()}
        </Link>
      </Button>
      {course.isPending ? (
        <LoadingState />
      ) : course.isError ? (
        <ErrorState error={course.error} onRetry={() => void course.refetch()} />
      ) : (
        <>
          <PageHeader
            title={`${course.data.subject.name} · ${course.data.group.name}`}
            description={`${t.group} ${course.data.group.name}`}
            actions={
              <>
                <Button asChild variant="outline">
                  <Link to="/actividades" search={{ courseId }}>
                    <BookOpen aria-hidden="true" /> Actividades de la clase
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/actividades/nueva" search={{ courseId }}>
                    <Plus aria-hidden="true" /> Nueva actividad
                  </Link>
                </Button>
              </>
            }
          />
          <Card className="grid gap-4">
            <div>
              <CardTitle>Lista de alumnos</CardTitle>
              <CardDescription>
                {course.data.students.length} {course.data.students.length === 1 ? "alumno" : "alumnos"}
              </CardDescription>
            </div>
            <StudentList students={course.data.students} />
          </Card>
        </>
      )}
    </div>
  );
}
