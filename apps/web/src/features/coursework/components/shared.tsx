import type { FileInfo, StudentStatus } from "@zynex/contracts";
import { Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { useInstitution } from "@/features/institution/api/institution-api";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { openDownload } from "../api/coursework-api";
import { formatBytes, formatDateTime } from "../lib/datetime";
import { STATUS_META } from "../lib/labels";

/** Estado del alumno con texto, icono y color. */
export function StatusBadge({ status, className }: { status: StudentStatus; className?: string }) {
  const { label, tone, icon: Icon } = STATUS_META[status];
  return (
    <Badge tone={tone} className={className}>
      <Icon className="size-3" aria-hidden="true" /> {label}
    </Badge>
  );
}

/** Zona horaria de la institución (si aún no carga, la del navegador solo para no dejar la fecha en blanco). */
export function useTimeZone(): string {
  const tz = useInstitution().data?.timezone;
  return tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Fecha y hora en la zona de la institución, con `<time>` para lectores de pantalla. */
export function DateTime({ iso, withTime = true }: { iso: string; withTime?: boolean }) {
  const tz = useTimeZone();
  return <time dateTime={iso}>{formatDateTime(iso, tz, withTime)}</time>;
}

/** Lista de archivos descargables. `pathFor` arma la ruta de la URL temporal de cada archivo. */
export function DownloadList({ files, pathFor }: { files: FileInfo[]; pathFor: (fileId: string) => string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (files.length === 0) return null;
  const download = async (f: FileInfo) => {
    setBusy(f.id);
    setError(null);
    try {
      await openDownload(pathFor(f.id));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="grid gap-2">
      <ul className="grid gap-1.5">
        {files.map((f) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => void download(f)}
              disabled={busy === f.id}
              className="flex w-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-left text-sm hover:border-foreground disabled:opacity-60"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="block text-xs text-muted-foreground">{formatBytes(f.sizeBytes)}</span>
              </span>
              {busy === f.id ? (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="sr-only">Descargar (se abre en una pestaña nueva)</span>
            </button>
          </li>
        ))}
      </ul>
      {error ? <Notice tone="error">{errorMessage(error)}</Notice> : null}
    </div>
  );
}

/** Enlaces externos (se abren en una pestaña nueva, sin acceso a esta página). */
export function LinkList({ links, className }: { links: { title?: string; url: string }[]; className?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className={cn("grid gap-1.5", className)}>
      {links.map((l) => (
        <li key={l.url}>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm hover:border-foreground"
          >
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-all">
              {l.title ? <span className="block font-medium">{l.title}</span> : null}
              <span className={l.title ? "block text-xs text-muted-foreground" : "font-medium"}>{l.url}</span>
            </span>
            <span className="sr-only">(se abre en una pestaña nueva)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Pares etiqueta/valor (fechas, política de tardías…). */
export function DataList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-semibold text-muted-foreground">{k}</dt>
          <dd className="min-w-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
