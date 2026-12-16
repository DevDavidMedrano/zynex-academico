import type { ExportTable } from "../../shared/kernel/export-table";

const escapeCell = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * CSV que Excel abre con acentos correctos (UTF-8 con BOM, decisión del usuario). Las celdas que empiezan con = + - @
 * se prefijan con «'» para que la hoja de cálculo no las ejecute como fórmula (inyección CSV).
 */
export function toCsv(table: ExportTable): string {
  const safe = (v: string | number | null) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
  const lines = [table.header, ...table.rows].map((r) => r.map((v) => escapeCell(safe(v))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

export function csvResponse(table: ExportTable): Response {
  const name = table.fileName.replace(/[^\p{L}\p{N}._ -]/gu, "_");
  return new Response(toCsv(table), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "no-store",
    },
  });
}
