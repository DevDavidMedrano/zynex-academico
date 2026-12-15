/**
 * Lector CSV pequeño para la importación (Excel → «Guardar como CSV UTF-8»).
 * Soporta comillas con "" escapadas, saltos de línea dentro de comillas, CRLF, BOM UTF-8 y
 * `;` como separador (Excel en español) detectado en el encabezado.
 */
export interface CsvTable {
  /** Encabezados normalizados: minúsculas, sin acentos ni espacios a los lados. */
  headers: string[];
  /** Filas de datos (sin el encabezado ni las líneas vacías), con las celdas en el orden de `headers`. */
  rows: string[][];
}

export function normalizeHeader(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

function detectDelimiter(text: string): "," | ";" {
  let commas = 0;
  let semicolons = 0;
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === "\n" || ch === "\r")) break;
    else if (!quoted && ch === ",") commas++;
    else if (!quoted && ch === ";") semicolons++;
  }
  return semicolons > commas ? ";" : ",";
}

function splitRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      record.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(cell);
      records.push(record);
      record = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || record.length > 0) {
    record.push(cell);
    records.push(record);
  }
  return records;
}

export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^﻿/, "");
  const records = splitRecords(text, detectDelimiter(text)).filter((r) => r.some((c) => c.trim() !== ""));
  const [header = [], ...rows] = records;
  return { headers: header.map(normalizeHeader), rows: rows.map((r) => r.map((c) => c.trim())) };
}

/** Escapa una celda para escribir un CSV. */
function escapeCell(value: string): string {
  return /[",;\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** URL `data:` de un CSV UTF-8 con BOM (para que Excel respete los acentos). */
export function csvDataUrl(rows: readonly (readonly string[])[]): string {
  const content = rows.map((r) => r.map(escapeCell).join(",")).join("\r\n");
  return `data:text/csv;charset=utf-8,${encodeURIComponent(`﻿${content}\r\n`)}`;
}
