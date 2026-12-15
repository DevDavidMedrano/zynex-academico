import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Choice<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  hint?: string;
}

const optionClass =
  "flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium has-[:checked]:border-foreground has-[:checked]:bg-primary-soft has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring";

/** Grupo de opciones (radio) con aspecto de botones segmentados; navegable con flechas como cualquier radio. */
export function RadioChoices<T extends string>({
  legend,
  name,
  value,
  onChange,
  choices,
  className,
}: {
  legend: string;
  name: string;
  value: T;
  onChange: (value: T) => void;
  /** Las opciones deshabilitadas («Próximamente») pueden tener un valor que el campo aún no admite. */
  choices: (Choice<T> | (Choice<string> & { disabled: true }))[];
  className?: string;
}) {
  return (
    <fieldset className={cn("grid min-w-0 gap-2", className)}>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <label key={c.value} className={optionClass}>
            <input
              type="radio"
              name={name}
              value={c.value}
              checked={value === c.value}
              disabled={c.disabled}
              onChange={() => !c.disabled && onChange(c.value as T)}
              className="size-4 accent-foreground"
            />
            <span>
              {c.label}
              {c.hint && <span className="block text-xs font-normal text-muted-foreground">{c.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Varias casillas (por ejemplo, formas de entrega). */
export function CheckboxChoices<T extends string>({
  legend,
  value,
  onChange,
  choices,
  error,
  errorId,
}: {
  legend: string;
  value: T[];
  onChange: (value: T[]) => void;
  choices: Choice<T>[];
  error?: string;
  errorId: string;
}) {
  return (
    <fieldset className="grid min-w-0 gap-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1.5 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <label key={c.value} className={optionClass}>
            <input
              type="checkbox"
              checked={value.includes(c.value)}
              disabled={c.disabled}
              onChange={(e) => onChange(e.target.checked ? [...value, c.value] : value.filter((v) => v !== c.value))}
              className="size-4 accent-foreground"
            />
            <span>
              {c.label}
              {c.hint && <span className="block text-xs font-normal text-muted-foreground">{c.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="text-xs font-semibold text-destructive-strong">
          {error}
        </p>
      )}
    </fieldset>
  );
}
