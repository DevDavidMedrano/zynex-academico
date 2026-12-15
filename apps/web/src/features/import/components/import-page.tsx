import type { ImportKind, ImportRequest, ImportResult } from "@zynex/contracts";
import { CheckCircle2, Download, FileUp, Loader2, RotateCcw, Upload, XCircle } from "lucide-react";
import { useId, useRef, useState } from "react";
import { CredentialsPanel } from "@/components/credentials/credentials-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { useTerminology } from "@/features/institution/lib/use-terminology";
import { errorMessage } from "@/lib/api-client";
import { csvDataUrl } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { useImport } from "../api/import-api";
import { buildImportRequest, rowNumber } from "../lib/build-import-request";
import { IMPORT_KINDS } from "../lib/import-columns";

const KINDS = Object.keys(IMPORT_KINDS) as ImportKind[];

const CREATED_LABELS: Record<keyof ImportResult["created"], [string, string]> = {
  users: ["usuario", "usuarios"],
  groups: ["grupo", "grupos"],
  subjects: ["materia", "materias"],
  courses: ["clase", "clases"],
  enrollments: ["inscripción", "inscripciones"],
};

interface Loaded {
  fileName: string;
  rows: Record<string, string>[];
  problems: string[];
  rowErrors: { row: number; message: string }[];
  request: ImportRequest | null;
}

function createdSummary(result: ImportResult, groupWords: [string, string]) {
  return (Object.entries(result.created) as [keyof ImportResult["created"], number][])
    .filter(([, n]) => n > 0)
    .map(([key, n]) => {
      const [one, many] = key === "groups" ? groupWords : CREATED_LABELS[key];
      return `${n} ${n === 1 ? one : many}`;
    });
}

export function ImportPage() {
  const t = useTerminology();
  const fileId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<ImportKind>("users");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const preview = useImport();
  const apply = useImport();
  const info = IMPORT_KINDS[kind];
  const columns = info.columns.map((c) => (c.key === "group" ? { ...c, label: t.group } : c));
  const groupWords: [string, string] = [t.groupLower, t.groups.toLowerCase()];

  const reset = () => {
    setLoaded(null);
    setReadError(null);
    preview.reset();
    apply.reset();
    if (fileRef.current) fileRef.current.value = "";
  };

  const onFile = async (file: File | undefined) => {
    preview.reset();
    apply.reset();
    setReadError(null);
    setLoaded(null);
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) {
      setReadError("El archivo debe ser .csv. En Excel usa «Guardar como» → «CSV UTF-8 (delimitado por comas)».");
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setReadError("No se pudo leer el archivo.");
      return;
    }
    const built = buildImportRequest(kind, text);
    const next: Loaded = built.ok
      ? { fileName: file.name, rows: built.rows, problems: [], rowErrors: [], request: built.request }
      : { fileName: file.name, rows: built.rows, problems: built.problems, rowErrors: built.rowErrors, request: null };
    setLoaded(next);
    if (next.request) preview.mutate({ ...next.request, dryRun: true });
  };

  const result = apply.data ?? preview.data;
  const rowErrors = loaded?.request ? (result?.errors ?? []) : (loaded?.rowErrors ?? []);
  const errorsByRow = new Map<number, string[]>();
  for (const e of rowErrors) errorsByRow.set(e.row, [...(errorsByRow.get(e.row) ?? []), e.message]);
  const canImport =
    loaded?.request !== null && loaded !== null && preview.isSuccess && preview.data.errors.length === 0 && !apply.data;

  return (
    <div className="grid grid-cols-1 gap-6">
      <PageHeader title="Importar" description="Carga usuarios, clases o inscripciones desde un archivo CSV." />

      <Card className="grid gap-5">
        <fieldset className="grid min-w-0 gap-2">
          <legend className="mb-1 font-bold">1. ¿Qué vas a importar?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {KINDS.map((k) => (
              <label
                key={k}
                className={cn(
                  "grid cursor-pointer gap-1 rounded-md border p-3 has-focus-visible:outline-3 has-focus-visible:outline-ring",
                  kind === k ? "border-foreground bg-primary-soft" : "border-border",
                )}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name="import-kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => {
                      setKind(k);
                      reset();
                    }}
                    className="accent-foreground"
                  />
                  {IMPORT_KINDS[k].title}
                </span>
                <span className="text-xs text-muted-foreground">{IMPORT_KINDS[k].description(t)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-2">
          <p className="font-bold">2. Prepara el archivo</p>
          <p className="text-sm text-muted-foreground">
            Columnas en este orden:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5">{info.columns.map((c) => c.header).join(",")}</code>.
            {kind === "users" && " El rol puede ser alumno, docente o administrador."} Desde Excel: «Guardar como» →
            «CSV UTF-8 (delimitado por comas)».
          </p>
          <Button asChild variant="outline" size="sm" className="justify-self-start">
            <a
              href={csvDataUrl([info.columns.map((c) => c.header), ...info.example])}
              download={`plantilla-${info.title.toLowerCase()}.csv`}
            >
              <Download aria-hidden="true" /> Descargar plantilla de {info.title.toLowerCase()}
            </a>
          </Button>
        </div>

        <div className="grid gap-2">
          <Label htmlFor={fileId} className="text-base font-bold">
            3. Sube el archivo .csv
          </Label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              id={fileId}
              type="file"
              accept=".csv,text/csv"
              aria-describedby={`${fileId}-hint`}
              onChange={(e) => void onFile(e.target.files?.[0])}
              className="w-full min-w-0 text-sm file:mr-3 file:h-10 file:cursor-pointer file:rounded-md file:border-0 file:bg-foreground file:px-4 file:font-bold file:text-white"
            />
            {loaded && (
              <Button variant="ghost" size="sm" onClick={reset}>
                <RotateCcw aria-hidden="true" /> Empezar de nuevo
              </Button>
            )}
          </div>
          <p id={`${fileId}-hint`} className="text-xs text-muted-foreground">
            Primero verás una vista previa; nada se guarda hasta que pulses «Importar».
          </p>
        </div>
      </Card>

      <div aria-live="polite" className="grid gap-4">
        {readError && <Notice tone="error">{readError}</Notice>}
        {loaded?.problems.map((p) => (
          <Notice key={p} tone="error">
            {p}
          </Notice>
        ))}
        {preview.isPending && (
          <Notice tone="info">
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Revisando {loaded?.rows.length} filas…
            </span>
          </Notice>
        )}
        {preview.isError && <Notice tone="error">{errorMessage(preview.error)}</Notice>}
      </div>

      {loaded && loaded.rows.length > 0 && (
        <Card className="grid gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Vista previa</CardTitle>
              <CardDescription>
                {loaded.fileName} · {loaded.rows.length} {loaded.rows.length === 1 ? "fila" : "filas"}
              </CardDescription>
            </div>
            {result && (
              <div className="flex flex-wrap gap-1.5">
                {rowErrors.length > 0 ? (
                  <Badge tone="danger">
                    <XCircle className="size-3" aria-hidden="true" /> {rowErrors.length}{" "}
                    {rowErrors.length === 1 ? "error" : "errores"}
                  </Badge>
                ) : (
                  <Badge tone="success">
                    <CheckCircle2 className="size-3" aria-hidden="true" /> Sin errores
                  </Badge>
                )}
                {result.skipped > 0 && <Badge tone="pending">{result.skipped} omitidas (ya existen)</Badge>}
              </div>
            )}
          </div>

          {preview.data && !apply.data && (
            <p className="text-sm">
              {preview.data.errors.length > 0
                ? "Corrige los errores en el archivo y vuelve a subirlo. No se importará nada mientras haya errores."
                : createdSummary(preview.data, groupWords).length > 0
                  ? `Se crearán: ${createdSummary(preview.data, groupWords).join(", ")}.`
                  : "No hay nada nuevo que crear: todas las filas ya existen."}
            </p>
          )}

          {rowErrors.length > 0 && (
            <ul className="grid max-h-48 gap-1 overflow-y-auto rounded-md border border-destructive/30 bg-destructive-soft p-3 text-sm">
              {rowErrors.map((e) => (
                <li key={`${e.row}-${e.message}`}>
                  <strong>Fila {e.row}:</strong> {e.message}
                </li>
              ))}
            </ul>
          )}

          <div className="max-h-96 overflow-y-auto">
            <Table label="Filas del archivo">
              <thead className="sticky top-0">
                <tr>
                  <Th>Fila</Th>
                  {columns.map((c) => (
                    <Th key={c.key}>{c.label}</Th>
                  ))}
                  <Th>Estado</Th>
                </tr>
              </thead>
              <tbody>
                {loaded.rows.map((row, i) => {
                  const n = rowNumber(i);
                  const errors = errorsByRow.get(n);
                  return (
                    <tr key={n} className={errors ? "bg-destructive-soft/60" : undefined}>
                      <Td className="tabular-nums text-muted-foreground">{n}</Td>
                      {columns.map((c) => (
                        <Td key={c.key} className="whitespace-nowrap">
                          {row[c.key] || <span className="text-muted-foreground">(vacío)</span>}
                        </Td>
                      ))}
                      <Td className="whitespace-nowrap">
                        {errors ? (
                          <span className="flex items-center gap-1 font-semibold text-destructive-strong">
                            <XCircle className="size-3.5" aria-hidden="true" /> Error
                          </span>
                        ) : result ? (
                          <span className="flex items-center gap-1 text-success-strong">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" /> Correcta
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>

          {!apply.data && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={!canImport || apply.isPending}
                onClick={() => loaded.request && apply.mutate({ ...loaded.request, dryRun: false })}
              >
                {apply.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Upload aria-hidden="true" />
                )}
                {apply.isPending ? "Importando…" : "Importar"}
              </Button>
              {!canImport && !preview.isPending && (
                <span className="text-sm text-muted-foreground">
                  Disponible cuando la vista previa no tenga errores.
                </span>
              )}
            </div>
          )}
          {apply.isError && <Notice tone="error">{errorMessage(apply.error)}</Notice>}
        </Card>
      )}

      {apply.data && (
        <Card className="grid gap-4">
          {apply.data.applied ? (
            <Notice tone="success" title="Importación terminada">
              {createdSummary(apply.data, groupWords).length > 0
                ? `Se crearon: ${createdSummary(apply.data, groupWords).join(", ")}.`
                : "No se creó nada nuevo."}
              {apply.data.skipped > 0 && ` Se omitieron ${apply.data.skipped} filas que ya existían.`}
            </Notice>
          ) : (
            <Notice tone="error" title="No se importó nada">
              El servidor encontró errores al aplicar la importación. Revisa el archivo y vuelve a intentarlo.
            </Notice>
          )}
          {apply.data.credentials.length > 0 && (
            <div className="grid gap-2">
              <CardTitle>Contraseñas temporales</CardTitle>
              <CredentialsPanel items={apply.data.credentials} />
            </div>
          )}
          <Button variant="outline" onClick={reset} className="justify-self-start">
            <FileUp aria-hidden="true" /> Importar otro archivo
          </Button>
        </Card>
      )}
    </div>
  );
}
