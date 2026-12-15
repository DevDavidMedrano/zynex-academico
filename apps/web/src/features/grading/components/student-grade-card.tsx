import type { StudentAssignment } from "@zynex/contracts";
import { RotateCcw, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { QUALITATIVE_LABELS, useGradeFormat } from "../lib/format";
import { RubricTable } from "./rubric-table";

/** Nota publicada en el detalle de la actividad del alumno (beta app.js:784-787). */
export function StudentGradeCard({ data }: { data: StudentAssignment }) {
  const fmt = useGradeFormat();
  const grade = data.grade;
  if (!grade) return null;
  const rubric = data.assignment.rubric;
  return (
    <Card className="grid min-w-0 gap-3 border-success/40 bg-success-soft/40">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <Star className="size-5" aria-hidden="true" /> Calificación
        </CardTitle>
        {grade.inRevision && (
          <Badge tone="pending">
            <RotateCcw className="size-3" aria-hidden="true" /> En corrección
          </Badge>
        )}
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <b
          className={cn(
            "text-3xl font-extrabold tabular-nums",
            fmt.isFailing(grade.value) && "text-destructive-strong",
          )}
        >
          {fmt.withScale(grade.value)}
        </b>
        {grade.qualitativeLevel && <span className="font-semibold">{QUALITATIVE_LABELS[grade.qualitativeLevel]}</span>}
        {fmt.isFailing(grade.value) && <span className="text-sm">(por debajo del mínimo aprobatorio)</span>}
      </p>
      {grade.inRevision && (
        <p className="text-sm">
          Tu docente pidió una corrección; esta nota cuenta hasta que califique la nueva versión.
        </p>
      )}
      {rubric && grade.rubricScores && (
        <RubricTable withPoints criteria={rubric.map((c) => ({ ...c, points: grade.rubricScores?.[c.id] ?? null }))} />
      )}
      {grade.penaltyPct > 0 && (
        <p className="text-sm">Incluye {grade.penaltyPct} % de penalización por entrega tardía.</p>
      )}
      {grade.feedback && (
        <div className="grid gap-1">
          <h3 className="text-sm font-bold">Retroalimentación</h3>
          <p className="whitespace-pre-line break-words text-sm">{grade.feedback}</p>
        </div>
      )}
    </Card>
  );
}
