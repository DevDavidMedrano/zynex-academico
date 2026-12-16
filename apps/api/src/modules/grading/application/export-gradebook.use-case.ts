import type { Actor } from "../../../shared/kernel/actor";
import { roundForDisplay } from "../../../shared/kernel/decimal";
import type { ExportTable } from "../../../shared/kernel/export-table";
import type { GetGradebookUseCase } from "./get-gradebook.use-case";
import type { GradingDeps } from "./grading.deps";

const CATEGORY_LABEL = {
  homework: "Tareas",
  exams: "Exámenes",
  projects: "Proyectos",
  participation: "Participación",
} as const;

/**
 * Concentrado en CSV (beta app.js:1941-1944): alumno, cada actividad «Título (Categoría)» con nota o marca
 * (EX exento, SC sin calificar, NE no entregó), y el final. Las notas en borrador se marcan.
 */
export class ExportGradebookUseCase {
  constructor(
    private readonly d: Pick<GradingDeps, "settings">,
    private readonly gradebook: GetGradebookUseCase,
  ) {}

  async execute(actor: Actor, courseId: string, termId?: string): Promise<ExportTable> {
    const [book, settings] = await Promise.all([
      this.gradebook.execute(actor, courseId, termId),
      this.d.settings.get(actor),
    ]);
    const n = (v: number | null) => (v === null ? "" : roundForDisplay(v, settings.decimals));
    return {
      fileName: `calificaciones ${book.course.subject} ${book.course.group}.csv`,
      header: [
        "Alumno",
        "Matrícula",
        ...book.assignments.map((a) => `${a.title} (${CATEGORY_LABEL[a.category]})`),
        "Final",
      ],
      rows: book.students.map((s) => [
        s.fullName,
        s.username,
        ...s.cells.map((c) =>
          c.value !== null
            ? `${n(c.value)}${c.draft ? " (borrador)" : ""}`
            : c.mark === "PENDING" || c.mark === null
              ? ""
              : c.mark,
        ),
        n(s.final),
      ]),
    };
  }
}
