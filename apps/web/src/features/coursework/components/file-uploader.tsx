import type { FileInfo } from "@zynex/contracts";
import { CheckCircle2, FileText, Loader2, Paperclip, X, XCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { errorMessage } from "@/lib/api-client";
import { precheckFile, type UploadLimits, uploadFile } from "../api/upload-file";
import { formatBytes } from "../lib/datetime";

interface PendingUpload {
  key: string;
  name: string;
  sizeBytes: number;
  progress: number;
  error: string | null;
  controller: AbortController;
}

/**
 * Selector de archivos con subida directa al almacenamiento. `value` son los archivos ya verificados por el servidor;
 * los que se están subiendo o fallaron se muestran aparte con su estado (texto + icono).
 * Avisa con `onBusyChange` mientras haya subidas en curso para bloquear el envío del formulario.
 */
export function FileUploader({
  label,
  hint,
  value,
  onChange,
  limits,
  maxFiles,
  disabled = false,
  onBusyChange,
}: {
  label: string;
  hint?: string;
  value: FileInfo[];
  onChange: (files: FileInfo[]) => void;
  limits: UploadLimits;
  maxFiles: number;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputId = useId();
  const hintId = useId();
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const valueRef = useRef(value);
  valueRef.current = value;
  const busy = pending.some((p) => p.error === null);

  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);
  // Al desmontar, cancela las subidas en curso.
  const pendingRef = useRef(pending);
  pendingRef.current = pending;
  useEffect(
    () => () => {
      for (const p of pendingRef.current) p.controller.abort();
    },
    [],
  );

  const update = (key: string, patch: Partial<PendingUpload>) =>
    setPending((list) => list.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  const drop = (key: string) => setPending((list) => list.filter((p) => p.key !== key));

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const inFlight = pending.filter((p) => p.error === null).length;
    let room = maxFiles - value.length - inFlight;
    for (const file of Array.from(files)) {
      const key = crypto.randomUUID();
      const controller = new AbortController();
      const base = { key, name: file.name, sizeBytes: file.size, progress: 0, controller };
      const problem = room <= 0 ? `Puedes adjuntar como máximo ${maxFiles} archivos.` : precheckFile(file, limits);
      if (problem) {
        setPending((list) => [...list, { ...base, error: problem }]);
        continue;
      }
      room -= 1;
      setPending((list) => [...list, { ...base, error: null }]);
      uploadFile(file, (progress) => update(key, { progress }), controller.signal)
        .then((info) => {
          drop(key);
          // Se actualiza la referencia al momento: dos subidas que terminan juntas no se pisan.
          const next = [...valueRef.current, info];
          valueRef.current = next;
          onChange(next);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          update(key, { error: errorMessage(error) });
        });
    }
  };

  const cancel = (p: PendingUpload) => {
    p.controller.abort();
    drop(p.key);
  };

  const full = value.length >= maxFiles;

  return (
    <div className="grid gap-2">
      <span className="text-sm font-semibold" id={`${inputId}-label`}>
        {label}
      </span>
      <label
        htmlFor={inputId}
        className="grid cursor-pointer justify-items-center gap-1 rounded-md border-2 border-dashed border-border bg-card px-4 py-5 text-center transition-colors hover:border-foreground has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
      >
        <Paperclip className="size-5 text-muted-foreground" aria-hidden="true" />
        <span className="font-semibold">Selecciona archivos o toma una foto</span>
        <span id={hintId} className="text-xs text-muted-foreground">
          {hint ??
            `${limits.allowedFormats.join(", ").toUpperCase()} · máx. ${limits.maxFileMb} MB por archivo · hasta ${maxFiles} archivos`}
        </span>
        <input
          id={inputId}
          type="file"
          multiple
          className="sr-only"
          aria-labelledby={`${inputId}-label`}
          aria-describedby={hintId}
          accept={limits.allowedFormats.map((f) => `.${f}`).join(",")}
          disabled={disabled || full}
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {(value.length > 0 || pending.length > 0) && (
        <ul className="grid gap-1.5" aria-label="Archivos adjuntos" aria-live="polite">
          {value.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"
            >
              <CheckCircle2 className="size-4 shrink-0 text-success-strong" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatBytes(f.sizeBytes)} · <span className="text-success-strong">Verificado</span>
                </span>
              </span>
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted disabled:opacity-50"
                onClick={() => onChange(value.filter((x) => x.id !== f.id))}
                disabled={disabled}
                aria-label={`Quitar ${f.name}`}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
          {pending.map((p) => (
            <li
              key={p.key}
              className={
                p.error
                  ? "flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2 text-sm"
                  : "flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"
              }
            >
              {p.error ? (
                <XCircle className="size-4 shrink-0 text-destructive-strong" aria-hidden="true" />
              ) : p.progress < 100 ? (
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.name}</span>
                {p.error ? (
                  <span className="block text-xs font-semibold text-destructive-strong">Rechazado: {p.error}</span>
                ) : (
                  <>
                    <span className="block text-xs text-muted-foreground">
                      {p.progress < 100 ? `Subiendo… ${p.progress} %` : "Verificando el archivo…"}
                    </span>
                    <progress
                      className="mt-1 block h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                      max={100}
                      value={p.progress}
                      aria-label={`Avance de ${p.name}`}
                    />
                  </>
                )}
              </span>
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
                onClick={() => cancel(p)}
                aria-label={p.error ? `Descartar ${p.name}` : `Cancelar subida de ${p.name}`}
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
