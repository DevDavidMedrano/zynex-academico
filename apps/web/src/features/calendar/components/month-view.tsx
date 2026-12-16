import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTimeZone } from "@/features/coursework/components/shared";
import { cn } from "@/lib/utils";
import {
  addDays,
  longDate,
  type MonthRef,
  monthOf,
  monthTitle,
  monthWeeks,
  shiftMonth,
  timeOf,
  WEEKDAYS,
} from "../lib/calendar";
import { type CalendarEvent, EventLink } from "./calendar-events";
import { EventRow } from "./event-row";

const MAX_CHIPS = 2;
const MAX_DOTS = 3;

const plural = (n: number) => `${n} ${n === 1 ? "fecha" : "fechas"}`;

/**
 * Vista Mes (beta app.js:427-459): cuadrícula lunes–domingo con hasta dos eventos por día y «+n más», hoy resaltado y
 * la lista del día seleccionado debajo. Teclado: flechas mueven el día (±1, ±7), Inicio/Fin van al lunes/domingo,
 * RePág/AvPág cambian de mes. Los chips de la cuadrícula son atajos de ratón; la lista del día es el camino accesible.
 */
export function MonthView({
  events,
  today,
  month,
  selected,
  onMonthChange,
  onSelect,
}: {
  events: CalendarEvent[];
  today: string;
  month: MonthRef;
  selected: string;
  onMonthChange: (month: MonthRef) => void;
  onSelect: (day: string) => void;
}) {
  const tz = useTimeZone();
  const dayRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusPending = useRef(false);
  const dayListRef = useRef<HTMLHeadingElement>(null);

  const byDay = new Map<string, CalendarEvent[]>();
  for (const e of [...events].sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))) {
    byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  }
  const weeks = monthWeeks(month);
  const monthKey = `${month.year}-${String(month.month + 1).padStart(2, "0")}`;
  // El día con foco: el seleccionado si está en este mes; si no, hoy o el día 1.
  const focusDay = selected.startsWith(monthKey) ? selected : today.startsWith(monthKey) ? today : `${monthKey}-01`;

  useEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    dayRefs.current.get(focusDay)?.focus();
  });

  const moveTo = (day: string) => {
    focusPending.current = true;
    onSelect(day);
    const target = monthOf(day);
    if (target.year !== month.year || target.month !== month.month) onMonthChange(target);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, day: string) => {
    const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const delta: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      Home: -weekday,
      End: 6 - weekday,
    };
    if (e.key in delta) {
      e.preventDefault();
      moveTo(addDays(day, delta[e.key] ?? 0));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const target = shiftMonth(month, e.key === "PageUp" ? -1 : 1);
      const lastDay = new Date(Date.UTC(target.year, target.month + 1, 0)).getUTCDate();
      const d = Math.min(Number(day.slice(8, 10)), lastDay);
      moveTo(`${target.year}-${String(target.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
  };

  const openDay = (day: string) => {
    onSelect(day);
    requestAnimationFrame(() => dayListRef.current?.focus());
  };

  const selectedEvents = byDay.get(selected) ?? [];
  const title = monthTitle(month);

  return (
    <div className="grid gap-5">
      <Card className="grid gap-3 p-3 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Mes anterior"
            onClick={() => onMonthChange(shiftMonth(month, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <h2
            className="min-w-0 flex-1 text-center text-base font-bold first-letter:uppercase sm:text-lg"
            aria-live="polite"
          >
            {title}
          </h2>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Mes siguiente"
            onClick={() => onMonthChange(shiftMonth(month, 1))}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onSelect(today);
              onMonthChange(monthOf(today));
            }}
          >
            Hoy
          </Button>
        </div>

        <table className="w-full table-fixed border-collapse text-sm" aria-label={`Calendario de ${title}`}>
          <thead>
            <tr>
              {WEEKDAYS.map((w) => (
                <th key={w.long} scope="col" className="pb-1 text-center text-xs font-semibold text-muted-foreground">
                  <abbr title={w.long} className="no-underline">
                    {w.short}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.find(Boolean) ?? "vacia"}>
                {week.map((day, i) => {
                  if (!day) {
                    // biome-ignore lint/suspicious/noArrayIndexKey: casillas vacías fijas de la semana.
                    return <td key={`x${i}`} className="border border-border bg-muted/40" />;
                  }
                  const list = byDay.get(day) ?? [];
                  const isToday = day === today;
                  const isSelected = day === selected;
                  const label = `${longDate(day)}${isToday ? ", hoy" : ""}: ${list.length ? plural(list.length) : "sin fechas"}`;
                  return (
                    <td
                      key={day}
                      className={cn(
                        "relative h-14 border border-border p-0 align-top sm:h-28",
                        isSelected && "bg-primary-soft",
                      )}
                    >
                      <button
                        ref={(el) => {
                          if (el) dayRefs.current.set(day, el);
                          else dayRefs.current.delete(day);
                        }}
                        type="button"
                        aria-label={label}
                        aria-pressed={isSelected}
                        tabIndex={day === focusDay ? 0 : -1}
                        onClick={() => onSelect(day)}
                        onKeyDown={(e) => onKeyDown(e, day)}
                        className="absolute inset-0 rounded-none focus-visible:outline-offset-[-3px]"
                      />
                      <span className="pointer-events-none relative grid gap-0.5 p-1 sm:p-1.5">
                        <span
                          className={cn(
                            "grid size-6 place-items-center rounded-full text-xs font-bold tabular-nums",
                            isToday && "bg-primary text-primary-foreground",
                          )}
                          aria-hidden="true"
                        >
                          {Number(day.slice(8, 10))}
                        </span>
                        {/* Móvil: puntos (decorativos; el número de fechas está en la etiqueta del día). */}
                        {list.length > 0 && (
                          <span className="flex items-center gap-0.5 sm:hidden" aria-hidden="true">
                            {list.slice(0, MAX_DOTS).map((e) => (
                              <i
                                key={e.id}
                                className={cn("size-1.5 rounded-full", e.done ? "bg-success" : "bg-foreground")}
                              />
                            ))}
                            {list.length > MAX_DOTS && <span className="text-[0.6rem] font-bold leading-none">+</span>}
                          </span>
                        )}
                      </span>
                      {/* Escritorio: hasta dos eventos y «+n más» (atajos con ratón; con teclado se usa la lista del día). */}
                      <span className="pointer-events-none relative hidden gap-0.5 px-1 pb-1 sm:grid">
                        {list.slice(0, MAX_CHIPS).map((e) => (
                          <EventLink
                            key={e.id}
                            event={e}
                            tabIndex={-1}
                            title={`${e.title} · ${timeOf(e.dueAt, tz)} h`}
                            className={cn(
                              "pointer-events-auto flex min-w-0 items-center gap-1 truncate rounded px-1 py-0.5 text-[0.7rem] leading-tight hover:underline",
                              e.done ? "bg-success-soft text-success-strong" : "bg-sidebar text-white",
                            )}
                          >
                            {e.done && <CheckCircle2 className="size-3 shrink-0" aria-hidden="true" />}
                            <span className="shrink-0 tabular-nums opacity-80">{timeOf(e.dueAt, tz)}</span>
                            <span className="truncate">{e.title}</span>
                          </EventLink>
                        ))}
                        {list.length > MAX_CHIPS && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => openDay(day)}
                            className="pointer-events-auto rounded px-1 text-left text-[0.7rem] font-semibold hover:underline"
                          >
                            +{list.length - MAX_CHIPS} más
                          </button>
                        )}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="grid size-4 place-items-center rounded-full bg-primary text-[0.6rem] font-bold text-primary-foreground">
              1
            </span>
            Hoy
          </span>
          <span className="flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-foreground" aria-hidden="true" /> Pendiente o publicada
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="size-3 text-success-strong" aria-hidden="true" /> Entregada o calificada
          </span>
          <span className="hidden sm:inline">Con el teclado, usa las flechas para cambiar de día.</span>
        </p>
      </Card>

      <section aria-labelledby="cal-day" className="grid gap-2">
        <h2 id="cal-day" ref={dayListRef} tabIndex={-1} className="text-lg font-bold first-letter:uppercase">
          {longDate(selected)}
        </h2>
        <div>
          {selectedEvents.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Sin fechas este día. Elige otro día del calendario para ver sus fechas.
            </p>
          ) : (
            <Card className="p-0">
              <ul>
                {selectedEvents.map((e) => (
                  <li key={e.id}>
                    <EventRow event={e} showDate={false} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </section>
    </div>
  );
}
