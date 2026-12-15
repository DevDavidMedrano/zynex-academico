import { AlertTriangle, ArrowDown } from "lucide-react";
import { CELL_META } from "@/features/coursework/lib/labels";
import { cn } from "@/lib/utils";
import { useGradeFormat } from "../lib/format";

type Mark = keyof typeof CELL_META;

/**
 * Celda de nota del docente: valor (cursiva + «borrador» si no está publicada) o marca EX/SC/NE/— con su texto.
 * Bajo el mínimo aprobatorio: rojo **y** flecha con texto para lectores de pantalla. Un faltante nunca es cero.
 */
export function GradeValue({
  value,
  draft = false,
  needsReview = false,
  mark,
  className,
}: {
  value: number | null;
  draft?: boolean;
  needsReview?: boolean;
  mark?: Mark | null;
  className?: string;
}) {
  const fmt = useGradeFormat();
  if (value === null) {
    const meta = mark ? CELL_META[mark] : { short: "—", label: "Sin calificación" };
    return (
      <span className={cn("font-mono font-bold text-muted-foreground", className)} title={meta.label}>
        <span aria-hidden="true">{meta.short}</span>
        <span className="sr-only">{meta.label}</span>
      </span>
    );
  }
  const failing = fmt.isFailing(value);
  return (
    <span className={cn("inline-flex flex-col leading-tight", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-bold tabular-nums",
          draft && "italic",
          failing && "text-destructive-strong",
        )}
        title={failing ? "Por debajo del mínimo aprobatorio" : undefined}
      >
        {fmt.format(value)}
        {failing && (
          <>
            <ArrowDown className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(por debajo del mínimo aprobatorio)</span>
          </>
        )}
      </span>
      {needsReview ? (
        <span className="inline-flex items-center gap-0.5 text-[0.7rem] font-semibold text-pending-strong">
          <AlertTriangle className="size-3" aria-hidden="true" /> revisar
        </span>
      ) : (
        draft && <span className="text-[0.7rem] font-normal italic text-muted-foreground">borrador</span>
      )}
    </span>
  );
}
