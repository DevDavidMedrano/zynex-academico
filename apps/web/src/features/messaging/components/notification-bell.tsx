import { useRouter } from "@tanstack/react-router";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useTimeZone } from "@/features/coursework/components/shared";
import { formatDateTime, formatRelative } from "@/features/coursework/lib/datetime";
import { errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { useMarkNotificationsRead, useNotifications } from "../api/messaging-api";

/** Solo rutas internas («/…», nunca «//host»): el enlace viene del servidor, pero no se sigue a otro sitio. */
const isInternal = (link: string | null): link is string => Boolean(link?.startsWith("/") && !link.startsWith("//"));

/** Campana de la barra superior (beta app.js:342-343, 372-393): no leídas, las 20 más recientes y marcar leídas. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const titleId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const tz = useTimeZone();
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const unread = notifications.data?.unread ?? 0;

  // Al abrir: foco al panel; Escape cierra y devuelve el foco; clic fuera cierra.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const openItem = (id: string, link: string | null, read: boolean) => {
    if (!read) markRead.mutate([id]);
    if (isInternal(link)) {
      setOpen(false);
      router.history.push(link);
    }
  };

  const label = `Notificaciones, ${unread === 1 ? "1 sin leer" : `${unread} sin leer`}`;

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        className="relative grid size-10 place-items-center rounded-md border border-border bg-card hover:border-foreground"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[0.7rem] font-bold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {unread > 0 ? label : ""}
      </span>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="absolute right-0 top-full z-30 mt-2 grid max-h-[min(32rem,calc(100dvh-6rem))] w-[min(23rem,calc(100vw-2rem))] grid-rows-[auto_1fr] overflow-hidden rounded-lg border border-border bg-card shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 id={titleId} className="font-bold">
              Notificaciones
            </h2>
            <Button
              variant="link"
              size="sm"
              className="h-auto px-0"
              onClick={() => markRead.mutate(undefined)}
              disabled={unread === 0 || markRead.isPending}
            >
              {markRead.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <CheckCheck aria-hidden="true" />
              )}
              Marcar todas como leídas
            </Button>
          </div>
          <div className="overflow-y-auto">
            {notifications.isPending ? (
              <p role="status" className="px-4 py-6 text-center text-sm text-muted-foreground">
                Cargando…
              </p>
            ) : notifications.isError ? (
              <p role="alert" className="px-4 py-6 text-center text-sm">
                No se pudieron cargar las notificaciones. {errorMessage(notifications.error)}
              </p>
            ) : notifications.data.items.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">Sin notificaciones.</p>
            ) : (
              <ul className="divide-y divide-border">
                {notifications.data.items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n.id, n.link, n.read)}
                      className={cn(
                        "flex w-full gap-3 px-4 py-3 text-left text-sm hover:bg-muted",
                        !n.read && "bg-primary-soft/60",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          n.read ? "bg-transparent" : "bg-primary-hover",
                        )}
                      />
                      <span className="min-w-0 flex-1">
                        {!n.read && <span className="sr-only">Sin leer: </span>}
                        <span className={cn("block break-words", !n.read && "font-semibold")}>{n.text}</span>
                        <time
                          dateTime={n.createdAt}
                          title={formatDateTime(n.createdAt, tz)}
                          className="block text-xs text-muted-foreground"
                        >
                          {formatRelative(n.createdAt)}
                        </time>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
