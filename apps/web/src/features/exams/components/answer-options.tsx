import { CheckCircle2, Circle, CircleDot, Square, SquareCheck, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnswerValue } from "../api/exams-api";

/**
 * Opciones de una pregunta ya contestada, con la correcta y la elegida marcadas con icono y texto (no solo color).
 * La usan la revisión del docente y la del alumno.
 */
export function AnswerOptions({
  type,
  options,
  answer,
}: {
  type: "single" | "multiple";
  options: { id: string; text: string; correct: boolean }[];
  answer: AnswerValue | null;
}) {
  const chosen = (id: string) => (Array.isArray(answer) ? answer.includes(id) : answer === id);
  const Picked = type === "single" ? CircleDot : SquareCheck;
  const NotPicked = type === "single" ? Circle : Square;
  return (
    <ul className="grid gap-1.5 text-sm">
      {options.map((o) => {
        const picked = chosen(o.id);
        const Mark = picked ? Picked : NotPicked;
        return (
          <li
            key={o.id}
            className={cn(
              "flex items-start gap-2 rounded-md border px-3 py-2",
              o.correct
                ? "border-success/40 bg-success-soft"
                : picked
                  ? "border-destructive/30 bg-destructive-soft"
                  : "border-border",
            )}
          >
            <Mark className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{o.text}</span>
            <span className="flex shrink-0 flex-wrap justify-end gap-x-2 text-xs font-semibold">
              {picked && <span>Elegida</span>}
              {o.correct ? (
                <span className="inline-flex items-center gap-1 text-success-strong">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> Correcta
                </span>
              ) : (
                picked && (
                  <span className="inline-flex items-center gap-1 text-destructive-strong">
                    <XCircle className="size-3.5" aria-hidden="true" /> Incorrecta
                  </span>
                )
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Respuesta abierta del alumno (o aviso si la dejó en blanco). */
export function OpenAnswer({ answer }: { answer: AnswerValue | null }) {
  const text = typeof answer === "string" ? answer.trim() : "";
  return (
    <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm whitespace-pre-line break-words">
      {text || <span className="text-muted-foreground italic">(sin respuesta)</span>}
    </div>
  );
}
