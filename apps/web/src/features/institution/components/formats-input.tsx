import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Lista de formatos de archivo como etiquetas. Acepta varios separados por comas. */
export function FormatsInput({
  id,
  value,
  onChange,
  describedBy,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  describedBy?: string;
  invalid?: boolean;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const items = draft
      .split(/[,;\s]+/)
      .map((v) => v.trim().toLowerCase().replace(/^\./, ""))
      .filter(Boolean);
    if (items.length === 0) return;
    onChange([...new Set([...value, ...items])]);
    setDraft("");
  };

  return (
    <div className="grid gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Formatos permitidos">
          {value.map((format) => (
            <li
              key={format}
              className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2.5 text-xs font-semibold"
            >
              {format}
              <button
                type="button"
                onClick={() => onChange(value.filter((f) => f !== format))}
                className="grid size-5 place-items-center rounded-full hover:bg-border"
                aria-label={`Quitar ${format}`}
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          placeholder="Ej. pdf, docx"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add} disabled={!draft.trim()}>
          <Plus aria-hidden="true" /> Agregar
        </Button>
      </div>
    </div>
  );
}
