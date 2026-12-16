import type { Actor } from "../../../shared/kernel/actor";
import { roundForDisplay } from "../../../shared/kernel/decimal";
import type { ExportTable } from "../../../shared/kernel/export-table";
import type { ExamsDeps } from "./exams.deps";
import type { ListExamResultsUseCase } from "./list-exam-results.use-case";

const STATUS_LABEL = {
  not_started: "No presentó",
  in_progress: "En curso",
  pending: "Por revisar",
  draft: "Nota en borrador",
  graded: "Calificado",
  exempt: "Exento",
} as const;

/** Resultados del examen en CSV: alumno, matrícula, estado, intentos y calificación del mejor intento. */
export class ExportExamResultsUseCase {
  constructor(
    private readonly d: Pick<ExamsDeps, "grades" | "assignments">,
    private readonly results: ListExamResultsUseCase,
  ) {}

  async execute(actor: Actor, assignmentId: string): Promise<ExportTable> {
    const [{ assignment }, r, decimals] = await Promise.all([
      this.d.assignments.forTeacher(actor, assignmentId),
      this.results.execute(actor, assignmentId),
      this.d.grades.decimals(actor),
    ]);
    return {
      fileName: `resultados ${assignment.title}.csv`,
      header: ["Alumno", "Matrícula", "Estado", "Intentos", "Calificación"],
      rows: r.rows.map((row) => [
        row.student.fullName,
        row.student.username,
        STATUS_LABEL[row.status],
        row.attempts,
        row.value === null ? "" : roundForDisplay(row.value, decimals),
      ]),
    };
  }
}
