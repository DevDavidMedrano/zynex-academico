import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeft, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useCourses } from "@/features/academic/api/academic-api";
import { useInstitution, useTerms } from "@/features/institution/api/institution-api";
import { useTeacherExam } from "../api/exams-api";
import { ExamForm } from "./exam-form";

const newRoute = getRouteApi("/_app/examenes/nuevo");
const editRoute = getRouteApi("/_app/examenes/$examId/editar");

function FormLoader({ examId, defaultCourseId }: { examId?: string; defaultCourseId?: string }) {
  const institution = useInstitution();
  const courses = useCourses();
  const terms = useTerms();
  const exam = useTeacherExam(examId ?? "", { enabled: Boolean(examId) });
  const queries = [institution, courses, terms, ...(examId ? [exam] : [])];
  const failed = queries.find((q) => q.isError);

  if (failed) return <ErrorState error={failed.error} onRetry={() => queries.forEach((q) => void q.refetch())} />;
  if (!institution.data || !courses.data || !terms.data || (examId && !exam.data)) return <LoadingState />;
  if (courses.data.length === 0) {
    return (
      <EmptyState
        icon={<Users className="size-6" aria-hidden="true" />}
        title="Aún no tienes clases asignadas"
        description="Necesitas al menos una clase para crear exámenes."
      />
    );
  }
  return (
    <ExamForm
      // Se vuelve a montar si cambia el examen (por ejemplo, al quedar bloqueado).
      key={examId ? `${examId}-${exam.data?.locked}` : "new"}
      institution={institution.data}
      courses={courses.data}
      terms={terms.data}
      existing={examId ? exam.data : undefined}
      defaultCourseId={defaultCourseId}
    />
  );
}

const backToList = (
  <Button asChild variant="ghost" size="sm" className="justify-self-start">
    <Link to="/examenes">
      <ArrowLeft aria-hidden="true" /> Exámenes
    </Link>
  </Button>
);

export function NewExamPage() {
  const { courseId } = newRoute.useSearch();
  return (
    <div className="grid grid-cols-1 gap-6">
      {backToList}
      <PageHeader
        title="Nuevo examen"
        description="Los alumnos lo presentan en línea; el reloj y la calificación automática los lleva el servidor."
      />
      <FormLoader defaultCourseId={courseId} />
    </div>
  );
}

export function EditExamPage() {
  const { examId } = editRoute.useParams();
  return (
    <div className="grid grid-cols-1 gap-6">
      {backToList}
      <PageHeader title="Editar examen" />
      <FormLoader examId={examId} />
    </div>
  );
}
