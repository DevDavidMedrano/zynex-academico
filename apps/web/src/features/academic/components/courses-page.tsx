import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { Table, Td, Th } from "@/components/ui/table";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { useCourses } from "../api/academic-api";
import { CourseFormDialog } from "./course-form-dialog";

export function CoursesPage() {
  const t = useTerminology();
  const courses = useCourses();
  const [open, setOpen] = useState(false);

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Clases"
        description={`Cada clase es una materia impartida a ${t.groupLower === "sección" ? "una" : "un"} ${t.groupLower} por un docente.`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus aria-hidden="true" /> Nueva clase
          </Button>
        }
      />
      <Card className="p-4">
        {courses.isPending ? (
          <LoadingState />
        ) : courses.isError ? (
          <ErrorState error={courses.error} onRetry={() => void courses.refetch()} />
        ) : courses.data.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="size-6" aria-hidden="true" />}
            title="Aún no hay clases"
            description="Crea una clase o impórtalas desde un CSV."
          />
        ) : (
          <Table label="Clases de la escuela">
            <thead>
              <tr>
                <Th>Materia</Th>
                <Th>{t.group}</Th>
                <Th>Docente</Th>
                <Th className="text-right">Alumnos</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {courses.data.map((c) => (
                <tr key={c.id} className="hover:bg-muted/50">
                  <Td className="font-semibold">{c.subject.name}</Td>
                  <Td>{c.group.name}</Td>
                  <Td className="whitespace-nowrap">{c.teacher.fullName}</Td>
                  <Td className="text-right tabular-nums">{c.studentsCount}</Td>
                  <Td className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/clases/$courseId" params={{ courseId: c.id }}>
                        Ver <span className="sr-only">{`${c.subject.name} · ${c.group.name}`}</span>
                        <ChevronRight aria-hidden="true" />
                      </Link>
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <CourseFormDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
