import type { AttendanceStatus } from "@zynex/contracts";
import { AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ATTENDANCE_META, formatPercentage, isBelowThreshold } from "../lib/labels";

export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  const { label, tone, icon: Icon } = ATTENDANCE_META[status];
  return (
    <Badge tone={tone}>
      <Icon className="size-3" aria-hidden="true" /> {label}
    </Badge>
  );
}

/** % de asistencia; bajo el umbral va en rojo **y** con texto e icono. */
export function AttendancePercentage({
  value,
  threshold,
  className,
}: {
  value: number | null;
  threshold: number;
  className?: string;
}) {
  const low = isBelowThreshold(value, threshold);
  return (
    <span className={cn("inline-flex flex-col items-end", className)}>
      <b className={cn("tabular-nums", low && "text-destructive-strong")}>
        {value === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">Sin registros</span>
          </>
        ) : (
          formatPercentage(value)
        )}
      </b>
      {low && (
        <span className="inline-flex items-center gap-1 text-right text-xs font-semibold text-destructive-strong">
          <AlertTriangle className="size-3" aria-hidden="true" /> bajo el umbral
        </span>
      )}
    </span>
  );
}

/** Barra visual (decorativa: el % siempre va en texto al lado). */
export function AttendanceBar({ value, threshold }: { value: number | null; threshold: number }) {
  const low = isBelowThreshold(value, threshold);
  return (
    <span className="relative block h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <span
        className={cn("absolute inset-y-0 left-0 rounded-full", low ? "bg-destructive" : "bg-success")}
        style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }}
      />
    </span>
  );
}
