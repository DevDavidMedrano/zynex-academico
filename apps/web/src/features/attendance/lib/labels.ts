import type { AttendanceStatus } from "@zynex/contracts";
import { CheckCircle2, Clock, FileCheck2, type LucideIcon, XCircle } from "lucide-react";

type Tone = "neutral" | "success" | "pending" | "danger";

/** Estados de asistencia con texto, icono y color (nunca solo color). Orden del pase de lista. */
export const ATTENDANCE_META: Record<
  AttendanceStatus,
  { label: string; short: string; tone: Tone; icon: LucideIcon; checked: string }
> = {
  present: {
    label: "Presente",
    short: "P",
    tone: "success",
    icon: CheckCircle2,
    checked: "has-[:checked]:border-success has-[:checked]:bg-success-soft has-[:checked]:text-success-strong",
  },
  late: {
    label: "Retardo",
    short: "R",
    tone: "pending",
    icon: Clock,
    checked: "has-[:checked]:border-pending has-[:checked]:bg-pending-soft has-[:checked]:text-pending-strong",
  },
  absent: {
    label: "Falta",
    short: "F",
    tone: "danger",
    icon: XCircle,
    checked:
      "has-[:checked]:border-destructive has-[:checked]:bg-destructive-soft has-[:checked]:text-destructive-strong",
  },
  excused: {
    label: "Justificada",
    short: "J",
    tone: "neutral",
    icon: FileCheck2,
    checked: "has-[:checked]:border-foreground has-[:checked]:bg-muted has-[:checked]:text-foreground",
  },
};

export const ATTENDANCE_ORDER: AttendanceStatus[] = ["present", "late", "absent", "excused"];

const pct = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

/** % de asistencia con un decimal como máximo; sin registros, «—» (nunca 0). */
export function formatPercentage(value: number | null): string {
  return value === null ? "—" : `${pct.format(value)} %`;
}

/** El umbral compara el % exacto (no el redondeado). */
export const isBelowThreshold = (value: number | null, threshold: number) => value !== null && value < threshold;
