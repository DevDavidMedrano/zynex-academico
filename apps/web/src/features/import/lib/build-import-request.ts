import { type ImportKind, type ImportRequest, ImportRequestSchema } from "@zynex/contracts";
import { type CsvTable, parseCsv } from "@/lib/csv";
import { IMPORT_KINDS } from "./import-columns";

/** Número de fila como lo reporta el servidor: la 1 es el encabezado. */
export const rowNumber = (index: number) => index + 2;

export type BuildResult =
  | { ok: true; rows: Record<string, string>[]; request: ImportRequest }
  | { ok: false; rows: Record<string, string>[]; problems: string[]; rowErrors: { row: number; message: string }[] };

/** Convierte el CSV en el cuerpo de la importación y lo valida con el mismo esquema que el servidor. */
export function buildImportRequest(kind: ImportKind, text: string): BuildResult {
  const table: CsvTable = parseCsv(text);
  const { columns } = IMPORT_KINDS[kind];
  const missing = columns.filter((c) => !table.headers.includes(c.header)).map((c) => c.header);
  if (missing.length > 0) {
    return {
      ok: false,
      rows: [],
      problems: [
        `Faltan columnas en el encabezado: ${missing.join(", ")}. Se esperaban: ${columns.map((c) => c.header).join(", ")}.`,
      ],
      rowErrors: [],
    };
  }

  const indexes = columns.map((c) => [c.key, table.headers.indexOf(c.header)] as const);
  const rows = table.rows.map((cells) => Object.fromEntries(indexes.map(([key, i]) => [key, cells[i] ?? ""])));
  if (rows.length === 0) return { ok: false, rows, problems: ["El archivo no tiene filas de datos."], rowErrors: [] };

  const parsed = ImportRequestSchema.safeParse({ kind, dryRun: true, rows });
  if (parsed.success) return { ok: true, rows, request: parsed.data };

  const problems: string[] = [];
  const rowErrors: { row: number; message: string }[] = [];
  for (const issue of parsed.error.issues) {
    const [first, index, field] = issue.path;
    if (first === "rows" && typeof index === "number") {
      const label = columns.find((c) => c.key === field)?.header;
      rowErrors.push({ row: rowNumber(index), message: label ? `${label}: ${issue.message}` : issue.message });
    } else if (first === "rows" && issue.code === "too_big") {
      problems.push(`El archivo tiene ${rows.length} filas; el máximo para este tipo es ${String(issue.maximum)}.`);
    } else problems.push(issue.message);
  }
  return { ok: false, rows, problems, rowErrors };
}
