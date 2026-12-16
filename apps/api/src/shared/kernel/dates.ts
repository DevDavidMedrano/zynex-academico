/** Fecha de calendario (AAAA-MM-DD) de un instante en una zona horaria (la de la escuela). Pura: usa Intl. */
export function localDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    instant,
  );
}
