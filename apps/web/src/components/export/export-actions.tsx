import { Download, Loader2, Printer, XCircle } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatDateTime } from "@/features/coursework/lib/datetime";
import { useInstitution } from "@/features/institution/api/institution-api";
import { errorMessage } from "@/lib/api-client";
import { downloadFile } from "@/lib/download";

/** «Descargar CSV»: descarga con la sesión; deshabilitado mientras se genera y con el error en texto si falla. */
export function DownloadCsvButton({
  path,
  fallbackName,
  label = "Descargar CSV",
  disabled,
}: {
  path: string;
  fallbackName: string;
  label?: string;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await downloadFile(path, fallbackName);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="grid gap-1 print:hidden">
      <Button type="button" variant="dark" onClick={() => void run()} disabled={busy || disabled} aria-busy={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
        {busy ? "Generando…" : label}
      </Button>
      <span aria-live="polite" className="empty:hidden">
        {error ? (
          <span className="flex max-w-64 items-start gap-1 text-xs font-semibold text-destructive-strong">
            <XCircle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
            No se pudo descargar: {errorMessage(error)}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** «Imprimir / PDF»: imprime el área marcada con `data-print-area` (el navegador permite guardarla como PDF). */
export function PrintButton({ disabled }: { disabled?: boolean }) {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} disabled={disabled} className="print:hidden">
      <Printer aria-hidden="true" /> Imprimir / PDF
    </Button>
  );
}

/**
 * Encabezado que solo aparece al imprimir: marca, escuela, título, filtros y fecha de generación (en la zona de la
 * escuela). La fecha se actualiza justo antes de imprimir, también con Ctrl+P.
 */
export function PrintHeader({ title, details }: { title: string; details: ReactNode[] }) {
  const school = useInstitution().data?.name ?? "";
  const tz = useTimeZone();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => flushSync(() => setNow(Date.now()));
    window.addEventListener("beforeprint", update);
    return () => window.removeEventListener("beforeprint", update);
  }, []);
  return (
    <div className="mb-3 hidden border-t-4 border-primary pt-2 print:block">
      <p className="text-sm font-extrabold tracking-[0.1em]">
        ZYNE<span className="text-primary-hover">X</span> ACADÉMICO{school ? ` · ${school}` : ""}
      </p>
      <h2 className="mt-1 text-xl font-extrabold">{title}</h2>
      {details.map((d, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lista fija de líneas descriptivas.
        <p key={i} className="text-sm text-muted-foreground">
          {d}
        </p>
      ))}
      <p className="text-xs text-muted-foreground">Generado el {formatDateTime(new Date(now).toISOString(), tz)}</p>
    </div>
  );
}
