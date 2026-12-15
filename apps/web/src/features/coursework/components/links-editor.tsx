import { Link2, Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const isHttpUrl = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

/** Agrega y quita enlaces. Con `withTitle`, cada enlace lleva un título opcional (material de apoyo). */
export function LinksEditor<T extends { url: string; title?: string }>({
  label,
  value,
  onChange,
  make,
  max,
  withTitle = false,
  disabled = false,
  error,
}: {
  label: string;
  value: T[];
  onChange: (links: T[]) => void;
  make: (url: string, title: string) => T;
  max: number;
  withTitle?: boolean;
  disabled?: boolean;
  error?: string;
}) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const shownError = problem ?? error;

  const add = () => {
    const clean = url.trim();
    if (!isHttpUrl(clean)) return setProblem("Escribe un enlace completo que empiece con https://");
    if (value.some((l) => l.url === clean)) return setProblem("Ese enlace ya está en la lista.");
    if (value.length >= max) return setProblem(`Puedes agregar como máximo ${max} enlaces.`);
    onChange([...value, make(clean, title.trim())]);
    setUrl("");
    setTitle("");
    setProblem(null);
  };

  return (
    <div className="grid gap-2">
      <Label htmlFor={`${id}-url`}>{label}</Label>
      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
        <div className={withTitle ? "grid gap-2 sm:grid-cols-2" : "grid"}>
          {withTitle && (
            <Input
              aria-label="Título del enlace (opcional)"
              placeholder="Título (opcional)"
              value={title}
              maxLength={120}
              disabled={disabled}
              onChange={(e) => setTitle(e.target.value)}
            />
          )}
          <Input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            placeholder="https://…"
            value={url}
            disabled={disabled}
            aria-invalid={Boolean(shownError)}
            aria-describedby={shownError ? `${id}-error` : undefined}
            onChange={(e) => {
              setUrl(e.target.value);
              setProblem(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
          />
        </div>
        <Button type="button" variant="outline" onClick={add} disabled={disabled || !url.trim()}>
          <Plus aria-hidden="true" /> Agregar
        </Button>
      </div>
      {shownError && (
        <p id={`${id}-error`} className="text-xs font-semibold text-destructive-strong">
          {shownError}
        </p>
      )}
      {value.length > 0 && (
        <ul className="grid gap-1.5" aria-label="Enlaces agregados">
          {value.map((l) => (
            <li
              key={l.url}
              className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"
            >
              <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-all">
                {l.title ? <span className="block font-medium">{l.title}</span> : null}
                <span className={l.title ? "text-xs text-muted-foreground" : ""}>{l.url}</span>
              </span>
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted disabled:opacity-50"
                onClick={() => onChange(value.filter((x) => x.url !== l.url))}
                disabled={disabled}
                aria-label={`Quitar ${l.title || l.url}`}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
