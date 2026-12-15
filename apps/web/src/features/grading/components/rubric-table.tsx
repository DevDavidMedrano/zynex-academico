import { formatPoints } from "../lib/format";

interface Row {
  name: string;
  description: string;
  max: number;
  /** Puntos obtenidos (al mostrar una nota); `null` = criterio sin calificar. */
  points?: number | null;
}

/** Criterios de una rúbrica en una lista compacta (sin tabla ancha: cabe a 360 px). */
export function RubricTable({ criteria, withPoints = false }: { criteria: Row[]; withPoints?: boolean }) {
  const total = criteria.reduce((s, c) => s + c.max, 0);
  const obtained = criteria.reduce((s, c) => s + (c.points ?? 0), 0);
  return (
    <div className="grid gap-1 text-sm">
      <ul className="grid divide-y divide-border rounded-md border border-border">
        {criteria.map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: los criterios no cambian de orden en esta vista.
          <li key={i} className="flex items-start justify-between gap-3 px-3 py-2">
            <span className="min-w-0">
              <span className="block font-semibold">{c.name}</span>
              {c.description && <span className="block text-xs text-muted-foreground">{c.description}</span>}
            </span>
            <span className="shrink-0 tabular-nums">
              {withPoints ? (
                <>
                  <b>{c.points === null || c.points === undefined ? "—" : formatPoints(c.points)}</b> /{" "}
                  {formatPoints(c.max)}
                </>
              ) : (
                <>{formatPoints(c.max)} pts</>
              )}
            </span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 bg-muted px-3 py-2 font-bold">
          <span>Total</span>
          <span className="tabular-nums">
            {withPoints ? `${formatPoints(Math.round(obtained * 1000) / 1000)} / ` : ""}
            {formatPoints(Math.round(total * 1000) / 1000)}
            {withPoints ? "" : " pts"}
          </span>
        </li>
      </ul>
    </div>
  );
}
