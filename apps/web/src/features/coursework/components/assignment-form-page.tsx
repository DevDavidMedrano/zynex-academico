import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useCourses } from "@/features/academic/api/academic-api";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useAssignment, useRoster } from "../api/coursework-api";
import { AssignmentForm } from "./assignment-form";

const newRoute = getRouteApi("/_app/actividades/nueva");
const editRoute = getRouteApi("/_app/actividades/$assignmentId/editar");

function FormLoader({ assignmentId, defaultCourseId }: { assignmentId?: string; defaultCourseId?: string }) {
  const institution = useInstitution();
  const courses = useCourses();
  const terms = useTerms();
  const assignment = useAssignment(assignmentId ?? "", { enabled: Boolean(assignmentId) });
  // Con notas no se cambia el tipo de evaluación ni los puntos (el servidor responde 409); el roster lo indica.
  const roster = useRoster(assignmentId ?? "", { enabled: Boolean(assignmentId) });
  const queries = [institution, courses, terms, ...(assignmentId ? [assignment, roster] : [])];
  const failed = queries.find((q) => q.isError);

  if (failed) return <ErrorState error={failed.error} onRetry={() => queries.forEach((q) => void q.refetch())} />;
  if (!institution.data || !courses.data || !terms.data || (assignmentId && (!assignment.data || !roster.data))) {
    return <LoadingState />;
  }
  if (courses.data.length === 0) {
    return (
      <EmptyState
        icon={<Users className="size-6" aria-hidden="true" />}
        title="Aún no tienes clases asignadas"
        description="Necesitas al menos una clase para crear actividades."
      />
    );
  }
  const existing = assignmentId ? assignment.data : undefined;
  return (
    <>
      {existing?.evaluation === "quiz" && (
        <Notice tone="warning">Esta actividad usa una evaluación que todavía no se puede editar aquí.</Notice>
      )}
      <AssignmentForm
        institution={institution.data}
        courses={courses.data}
        terms={terms.data}
        existing={existing}
        defaultCourseId={defaultCourseId}
        hasGrades={Boolean(roster.data?.rows.some((r) => r.grade !== null))}
      />
    </>
  );
}

export function NewAssignmentPage() {
  const { courseId } = newRoute.useSearch();
  return (
    <div className="grid grid-cols-1 gap-6">
      <Button asChild variant="ghost" size="sm" className="justify-self-start">
        <Link to="/actividades">
          <ArrowLeft aria-hidden="true" /> Actividades
        </Link>
      </Button>
      <PageHeader
        title="Nueva actividad"
        description="Los valores por defecto sirven para la mayoría de las tareas; ajusta solo lo necesario."
      />
      <FormLoader defaultCourseId={courseId} />
    </div>
  );
}

export function EditAssignmentPage() {
  const { assignmentId } = editRoute.useParams();
  return (
    <div className="grid grid-cols-1 gap-6">
      <Button asChild variant="ghost" size="sm" className="justify-self-start">
        <Link to="/actividades/$assignmentId" params={{ assignmentId }}>
          <ArrowLeft aria-hidden="true" /> Volver a la actividad
        </Link>
      </Button>
      <PageHeader title="Editar actividad" />
      <FormLoader assignmentId={assignmentId} />
    </div>
  );
}
