import { isoToLocalInput } from "@/features/coursework/lib/datetime";

/**
 * Utilidades de presentación del calendario. Los días se calculan en la zona horaria de la escuela como cadenas
 * «AAAA-MM-DD» y la aritmética se hace en UTC para no depender de la zona del navegador.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** Día («AAAA-MM-DD») de un instante en la zona de la escuela. */
export const dayKey = (iso: string, timeZone: string) => isoToLocalInput(iso, timeZone).slice(0, 10);

const toUtc = (key: string) => {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

export const addDays = (key: string, days: number) => fromUtc(toUtc(key) + days * 86_400_000);
const diffDays = (a: string, b: string) => Math.round((toUtc(a) - toUtc(b)) / 86_400_000);
/** 0 = lunes … 6 = domingo. */
const weekdayMonday = (key: string) => (new Date(toUtc(key)).getUTCDay() + 6) % 7;

export interface MonthRef {
  year: number;
  /** 0–11 */
  month: number;
}

export const monthOf = (key: string): MonthRef => {
  const [y, m] = key.split("-").map(Number) as [number, number];
  return { year: y, month: m - 1 };
};

export const shiftMonth = ({ year, month }: MonthRef, delta: number): MonthRef => {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
};

/** Semanas (lunes a domingo) del mes; `null` en las casillas fuera del mes. */
export function monthWeeks({ year, month }: MonthRef): (string | null)[][] {
  const first = `${year}-${pad(month + 1)}-01`;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: weekdayMonday(first) }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("es-MX", { timeZone: "UTC", ...options });
    fmtCache.set(key, f);
  }
  return f;
}
const atNoon = (key: string) => new Date(`${key}T12:00:00Z`);

/** «diciembre de 2026» */
export const monthTitle = ({ year, month }: MonthRef) =>
  fmt({ month: "long", year: "numeric" }).format(new Date(Date.UTC(year, month, 15)));
/** «martes, 22 de diciembre de 2026» (para lectores de pantalla y títulos). */
export const longDate = (key: string) =>
  fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(atNoon(key));
/** Partes del bloque de fecha de la lista: «22», «dic», «mar». */
export const dateBlock = (key: string) => ({
  day: Number(key.slice(8, 10)),
  month: fmt({ month: "short" }).format(atNoon(key)).replace(".", ""),
  weekday: fmt({ weekday: "short" }).format(atNoon(key)).replace(".", ""),
});
/** «lun», «mar»… para la cabecera de la cuadrícula. */
export const WEEKDAYS = Array.from({ length: 7 }, (_, i) => {
  const key = addDays("2026-12-14", i); // 14 dic 2026 es lunes
  return {
    short: fmt({ weekday: "short" }).format(atNoon(key)).replace(".", ""),
    long: fmt({ weekday: "long" }).format(atNoon(key)),
  };
});

/** «23:59» en la zona de la escuela. */
export const timeOf = (iso: string, timeZone: string) => isoToLocalInput(iso, timeZone).slice(11, 16);

export type Bucket = "past" | "today" | "tomorrow" | "week" | "next_week" | "later";
export const BUCKET_ORDER: Bucket[] = ["past", "today", "tomorrow", "week", "next_week", "later"];

/** Grupo de la lista por fechas respecto a hoy, con semanas de lunes a domingo (beta app.js:90-100). */
export function bucketOf(key: string, today: string): Bucket {
  const diff = diffDays(key, today);
  const untilSunday = 6 - weekdayMonday(today);
  if (diff < 0) return "past";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= untilSunday) return "week";
  if (diff <= untilSunday + 7) return "next_week";
  return "later";
}
