import type { Actor } from "../../../shared/kernel/actor";
import { roundForDisplay } from "../../../shared/kernel/decimal";
import type { ExportTable } from "../../../shared/kernel/export-table";
import type { FollowUpReason } from "../domain/follow-up";
import type { GetFollowUpReportUseCase } from "./get-follow-up-report.use-case";
import type { ReportsCollaborators } from "./ports/reports.port";

const REASON_LABEL: Record<FollowUpReason, string> = {
  low_average: "Promedio bajo",
  attendance: "Asistencia",
  missing_work: "No entregas",
};

/** Tabla del reporte de seguimiento para CSV (beta: Grupo, Alumno, Promedio, Asistencia %, % Entregas, …). */
export class ExportFollowUpUseCase {
  constructor(
    private readonly c: ReportsCollaborators,
    private readonly report: GetFollowUpReportUseCase,
  ) {}

  async execute(
    actor: Actor,
    filter: { courseId?: string; termId?: string; onlyAtRisk: boolean },
  ): Promise<ExportTable> {
    const [r, settings] = await Promise.all([this.report.execute(actor, filter), this.c.settings(actor)]);
    const n = (v: number | null, d = settings.decimals) => (v === null ? "" : roundForDisplay(v, d));
    return {
      fileName: "seguimiento.csv",
      header: [
        "Clase",
        "Alumno",
        "Matrícula",
        "Promedio",
        "Asistencia %",
        "% Entregas",
        "No entregadas",
        "Pendientes",
        "Seguimiento",
      ],
      rows: r.rows.map((row) => [
        `${row.course.subject} · ${row.course.group}`,
        row.student.fullName,
        row.student.username,
        n(row.final),
        n(row.attendance, 0),
        n(row.delivery, 0),
        row.missing,
        row.pending,
        row.reasons.map((x) => REASON_LABEL[x]).join("; "),
      ]),
    };
  }
}
