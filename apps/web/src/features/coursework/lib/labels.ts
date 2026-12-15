import type { AssignmentKind, StudentStatus } from "@zynex/contracts";
import { AlarmClock, Ban, CheckCircle2, Clock, Eye, type LucideIcon, MapPin, RotateCcw, Star } from "lucide-react";

type Tone = "neutral" | "success" | "pending" | "danger";

export const KIND_LABELS: Record<AssignmentKind, string> = {
  homework: "Tarea",
  practice: "Práctica",
  project: "Proyecto",
  exam: "Examen",
  participation: "Participación",
};

export const STATUS_META: Record<StudentStatus, { label: string; tone: Tone; icon: LucideIcon }> = {
  pending: { label: "Pendiente", tone: "pending", icon: Clock },
  overdue: { label: "Vencida", tone: "danger", icon: AlarmClock },
  in_person: { label: "Presencial", tone: "neutral", icon: MapPin },
  submitted: { label: "Entregada", tone: "success", icon: CheckCircle2 },
  late: { label: "Entregada con retraso", tone: "pending", icon: CheckCircle2 },
  in_review: { label: "En revisión", tone: "neutral", icon: Eye },
  revision_requested: { label: "En corrección", tone: "pending", icon: RotateCcw },
  graded: { label: "Calificada", tone: "success", icon: Star },
  exempt: { label: "Exento", tone: "neutral", icon: Ban },
};

/** Celda de nota del docente (Fase 2: aún sin notas). Un faltante nunca se muestra como cero. */
export const CELL_META = {
  EX: { short: "EX", label: "Exento" },
  SC: { short: "SC", label: "Sin calificar" },
  NE: { short: "NE", label: "No entregó" },
  PENDING: { short: "—", label: "En plazo" },
} as const;

export const MODE_LABELS = {
  files: "Archivos y fotos",
  text: "Respuesta escrita",
  links: "Enlaces",
  in_person: "Actividad presencial",
} as const;

export const LATE_POLICY_LABELS = { allow: "Permitir", block: "Bloquear", penalize: "Penalizar" } as const;

export function latePolicyText(policy: keyof typeof LATE_POLICY_LABELS, pct: number): string {
  if (policy === "allow") return "Permitidas";
  if (policy === "block") return "No permitidas";
  return `Permitidas con ${pct} % de penalización`;
}

export const PUBLICATION_LABELS = { draft: "Borrador", scheduled: "Programada", published: "Publicada" } as const;
