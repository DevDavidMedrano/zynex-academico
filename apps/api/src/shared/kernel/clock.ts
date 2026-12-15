/** Fuente de tiempo inyectable: las reglas con fechas límite se prueban con un reloj fijo, nunca con la hora real. */
export interface Clock {
  now(): Date;
}
