import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, ClipboardX, type LucideIcon, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useTeacherDashboard } from "../api/reports-api";

const linkClass = "group block h-full rounded-lg";

function CardBody({
  label,
  value,
  description,
  icon: Icon,
  linkText,
}: {
  label: string;
  value: number;
  description: string;
  icon: LucideIcon;
  linkText: string;
}) {
  return (
    <Card className="grid h-full gap-1 p-4 transition-colors group-hover:border-foreground">
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-muted-foreground">{label}</span>
        <Icon
          className={value > 0 ? "size-4 text-pending-strong" : "size-4 text-muted-foreground"}
          aria-hidden="true"
        />
      </span>
      <span className="text-3xl font-extrabold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{description}</span>
      <span className="mt-1 flex items-center gap-1 text-sm font-semibold">
        {linkText} <ArrowRight className="size-3.5" aria-hidden="true" />
      </span>
    </Card>
  );
}

/** Seguimiento del Inicio del docente (beta app.js:945-949): misma regla que Reportes, calculada en el servidor. */
export function TeacherFollowUpCards() {
  const q = useTeacherDashboard();
  return (
    <section aria-labelledby="seguimiento" className="grid gap-3">
      <h2 id="seguimiento" className="text-lg font-bold">
        Seguimiento
      </h2>
      {q.isPending ? (
        <LoadingState />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-3">
            <li>
              <Link to="/reportes" search={{ onlyAtRisk: true }} className={linkClass}>
                <CardBody
                  label="En seguimiento"
                  value={q.data.atRisk}
                  description="Alumnos con promedio o asistencia bajo el umbral, o varias no entregadas"
                  icon={AlertTriangle}
                  linkText="Ver en Reportes"
                />
              </Link>
            </li>
            <li>
              <Link to="/reportes" className={linkClass}>
                <CardBody
                  label="Actividades no entregadas"
                  value={q.data.missingWork}
                  description="Entregas vencidas sin enviar (alumno × actividad)"
                  icon={ClipboardX}
                  linkText="Ver en Reportes"
                />
              </Link>
            </li>
            <li>
              <Link to="/evaluaciones" search={{ status: "revision" }} className={linkClass}>
                <CardBody
                  label="Correcciones abiertas"
                  value={q.data.openRevisions}
                  description="Entregas con corrección solicitada en espera del alumno"
                  icon={RotateCcw}
                  linkText="Ver en Evaluaciones"
                />
              </Link>
            </li>
          </ul>
          <p className="text-xs text-muted-foreground">Indicadores de seguimiento, no diagnósticos del estudiante.</p>
        </>
      )}
    </section>
  );
}
