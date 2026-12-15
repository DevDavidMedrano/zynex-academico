import { InvalidTermError } from "./institutions.errors";

/** Periodo del ciclo (parcial, bimestre…). Fechas como texto ISO `AAAA-MM-DD` (fechas de calendario, sin hora). */
export interface Term {
  id: string;
  institutionId: string;
  name: string;
  position: number;
  startsOn: string | null;
  endsOn: string | null;
}

/** El inicio no puede ser posterior al fin y no puede traslaparse con otro periodo con fechas. */
export function assertValidTermDates(term: Pick<Term, "id" | "startsOn" | "endsOn">, others: readonly Term[]): void {
  const { startsOn, endsOn } = term;
  if (startsOn && endsOn && startsOn > endsOn) {
    throw new InvalidTermError("La fecha de inicio debe ser anterior o igual a la de fin.");
  }
  if (!startsOn || !endsOn) return;
  const overlap = others.find(
    (o) => o.id !== term.id && o.startsOn && o.endsOn && o.startsOn <= endsOn && startsOn <= o.endsOn,
  );
  if (overlap) throw new InvalidTermError(`Las fechas se traslapan con «${overlap.name}».`);
}
