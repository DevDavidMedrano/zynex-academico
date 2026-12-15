import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

const TONES = {
  info: { icon: Info, className: "border-border bg-muted" },
  success: { icon: CheckCircle2, className: "border-success/30 bg-success-soft" },
  warning: { icon: AlertTriangle, className: "border-pending/40 bg-pending-soft" },
  error: { icon: XCircle, className: "border-destructive/30 bg-destructive-soft" },
} as const;

/**
 * Aviso en línea con icono y texto (nunca solo color). Los errores se anuncian con `role="alert"`
 * y el resto con `role="status"` para lectores de pantalla.
 */
export function Notice({
  tone = "info",
  title,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { tone?: keyof typeof TONES; title?: string }) {
  const { icon: Icon, className: toneClass } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-2.5 rounded-md border px-3.5 py-3 text-sm", toneClass, className)}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
