import { CalendarCheck, ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { BUCKET_ORDER, type Bucket, bucketOf } from "../lib/calendar";
import type { CalendarEvent } from "./calendar-events";
import { EventRow } from "./event-row";

const BUCKET_LABELS: Record<Bucket, string> = {
  past: "Vencidas",
  today: "Hoy",
  tomorrow: "Mañana",
  week: "Esta semana",
  next_week: "Próxima semana",
  later: "Más adelante",
};

const byDate = (a: CalendarEvent, b: CalendarEvent) => Date.parse(a.dueAt) - Date.parse(b.dueAt);

function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold tabular-nums text-foreground">{n}</span>;
}

/**
 * Lista por fechas (beta app.js:414-425): pendientes agrupadas respecto a hoy y, aparte y plegadas, las entregadas y
 * calificadas. Las fechas pasadas van de la más reciente a la más antigua.
 */
export function AgendaView({
  events,
  today,
  audience,
}: {
  events: CalendarEvent[];
  today: string;
  audience: "teacher" | "student";
}) {
  const pending = events.filter((e) => !e.done).sort(byDate);
  const done = events.filter((e) => e.done).sort((a, b) => byDate(b, a));
  const groups = BUCKET_ORDER.map((bucket) => {
    const items = pending.filter((e) => bucketOf(e.day, today) === bucket);
    return { bucket, items: bucket === "past" ? [...items].reverse() : items };
  }).filter((g) => g.items.length > 0);
  const pastLabel = audience === "teacher" ? "Fechas pasadas" : BUCKET_LABELS.past;

  return (
    <div className="grid gap-5">
      {groups.length === 0 && (
        <EmptyState
          icon={<CalendarCheck className="size-6" aria-hidden="true" />}
          title={audience === "student" ? "No tienes actividades pendientes" : "No hay fechas límite con este filtro"}
          description={
            audience === "teacher" ? "Aquí aparecen las actividades y exámenes publicados o programados." : undefined
          }
        />
      )}
      {groups.map(({ bucket, items }) => (
        <section key={bucket} aria-labelledby={`ag-${bucket}`} className="grid gap-2">
          <h3
            id={`ag-${bucket}`}
            className={cn(
              "flex items-center gap-2 text-base font-bold",
              bucket === "past" && audience === "student" && "text-destructive-strong",
              bucket === "today" && "text-pending-strong",
            )}
          >
            {bucket === "past" ? pastLabel : BUCKET_LABELS[bucket]} <Count n={items.length} />
          </h3>
          <Card className="p-0">
            <ul>
              {items.map((e) => (
                <li key={e.id}>
                  <EventRow event={e} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
      {done.length > 0 && (
        <details className="group grid gap-2">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-1 text-base font-bold [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            Entregadas y calificadas <Count n={done.length} />
          </summary>
          <Card className="mt-2 p-0">
            <ul>
              {done.map((e) => (
                <li key={e.id}>
                  <EventRow event={e} />
                </li>
              ))}
            </ul>
          </Card>
        </details>
      )}
    </div>
  );
}
