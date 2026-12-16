import { ChevronRight } from "lucide-react";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatRelative } from "@/features/coursework/lib/datetime";
import { cn } from "@/lib/utils";
import { dateBlock, longDate, timeOf } from "../lib/calendar";
import { type CalendarEvent, EventLink } from "./calendar-events";

/**
 * Fila de un evento: bloque de fecha (o de hora en la lista del día), título, tipo, clase, hora y estado con texto.
 * `showDate=false` en la lista de un día concreto.
 */
export function EventRow({ event, showDate = true }: { event: CalendarEvent; showDate?: boolean }) {
  const tz = useTimeZone();
  const block = dateBlock(event.day);
  const time = timeOf(event.dueAt, tz);
  return (
    <EventLink
      event={event}
      className={cn(
        "flex items-center gap-3 border-b border-border px-3 py-3 last:border-b-0 hover:bg-muted sm:px-4",
        event.done && "text-muted-foreground",
      )}
    >
      <span
        className="grid w-12 shrink-0 justify-items-center rounded-md bg-muted px-1 py-1.5 text-center leading-none"
        aria-hidden="true"
      >
        {showDate ? (
          <>
            <b className="text-lg leading-none text-foreground">{block.day}</b>
            <span className="mt-0.5 text-xs uppercase">{block.month}</span>
            <span className="text-[0.7rem] text-muted-foreground">{block.weekday}</span>
          </>
        ) : (
          <>
            <b className="text-sm leading-none text-foreground">{time}</b>
            <span className="mt-0.5 text-xs">h</span>
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("font-semibold text-foreground", event.done && "font-medium")}>{event.title}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">{event.kind}</span>
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {event.course} ·{" "}
          <time dateTime={event.dueAt}>
            {showDate && <span className="sr-only">{longDate(event.day)}, </span>}
            {time} h
          </time>
          {!event.done && <> · {formatRelative(event.dueAt)}</>}
          {event.newDeadline && <> · nuevo plazo</>}
        </span>
        <span className="mt-1.5 flex sm:hidden">{event.status}</span>
      </span>
      <span className="hidden sm:flex">{event.status}</span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </EventLink>
  );
}
