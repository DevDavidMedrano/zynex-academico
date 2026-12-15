import { ValidationError } from "./domain-error";

/**
 * Valores guardados con 3 decimales (`numeric(p,3)`) representados como milésimas enteras: sumas y comparaciones exactas.
 * Ver docs/adr/0003-representacion-de-calificaciones.md.
 */
export type Milli = number;

const DECIMAL_RE = /^-?\d+(\.\d{1,3})?$/;

/** «9.5» o 9.5 → 9500. Rechaza más de 3 decimales para no redondear en silencio. */
export function toMilli(value: string | number): Milli {
  const text = typeof value === "number" ? String(value) : value.trim();
  if (!DECIMAL_RE.test(text)) {
    throw new ValidationError(`«${text}» no es un número válido con hasta 3 decimales.`);
  }
  const [int = "0", frac = ""] = text.replace("-", "").split(".");
  const milli = Number(int) * 1000 + Number(frac.padEnd(3, "0"));
  return text.startsWith("-") ? -milli : milli;
}

/** 9500 → 9.5 (para la API) */
export const fromMilli = (milli: Milli): number => milli / 1000;

/** 9500 → «9.500» (para guardar en `numeric`). */
export const milliToDecimalString = (milli: Milli): string => {
  const sign = milli < 0 ? "-" : "";
  const abs = Math.abs(milli);
  return `${sign}${Math.trunc(abs / 1000)}.${String(abs % 1000).padStart(3, "0")}`;
};

/**
 * Único redondeo, al final y solo para mostrar: mitad hacia arriba con los decimales de la institución,
 * corrigiendo el error de representación binaria (1.005 → 1.01, 2.675 → 2.68).
 */
export function roundForDisplay(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Number((value * factor).toPrecision(12));
  return Math.round(scaled + Number.EPSILON * Math.sign(scaled)) / factor;
}
