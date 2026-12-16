/** Tabla para exportar: la arma el caso de uso; la presentación la convierte al formato (CSV). */
export interface ExportTable {
  fileName: string;
  header: string[];
  rows: (string | number | null)[][];
}
