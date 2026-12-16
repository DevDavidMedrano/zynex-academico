import { Link, Outlet, useMatches } from "@tanstack/react-router";
import { Menu, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMe } from "@/features/auth/api/auth-api";
import { Brand } from "@/features/auth/components/brand";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { useInstitution } from "@/features/institution/api/institution-api";
import { getTerminology } from "@/features/institution/lib/terminology";
import { NotificationBell } from "@/features/messaging/components/notification-bell";
import { ROLE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { NAV_BY_ROLE } from "./navigation";

const linkClass =
  "flex items-center gap-2.5 rounded-md px-3 py-2.5 font-medium text-sidebar-foreground hover:bg-sidebar-muted hover:text-white";
const activeLink = { className: "!bg-primary !text-primary-foreground font-bold" } as const;

export function AppShell() {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const me = useMe().data;
  const institution = useInstitution().data;
  const t = getTerminology(institution);
  const matches = useMatches();
  const title =
    [...matches]
      .reverse()
      .find((m) => m.staticData.title)
      ?.staticData.title?.(t) ?? "";

  useEffect(() => {
    document.title = title ? `${title} · ZYNEX Académico` : "ZYNEX Académico";
  }, [title]);

  // Menú móvil: el foco entra al abrir (cuando el panel ya es visible), Escape cierra y el foco vuelve al botón.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => closeRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      openRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const nav = me ? NAV_BY_ROLE[me.role] : [];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[250px_1fr]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:font-bold"
      >
        Saltar al contenido
      </a>

      <aside
        id="menu-principal"
        aria-label="Menú principal"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar px-3.5 py-5 text-white transition-transform md:visible md:sticky md:top-0 md:h-screen md:w-auto md:translate-x-0",
          // Cerrado en móvil también sale del orden de tabulación (invisible).
          open ? "visible translate-x-0" : "invisible -translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-2 pb-5">
          <Link to="/" onClick={() => setOpen(false)} aria-label="ZYNEX Académico, ir al inicio">
            <Brand />
          </Link>
          <button
            ref={closeRef}
            type="button"
            className="rounded-md p-1.5 md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Secciones" className="-mx-1 grid gap-1 overflow-y-auto px-1">
          {nav.map(({ label, icon: Icon, to, exact }) =>
            to ? (
              <Link
                key={label(t)}
                to={to}
                onClick={() => setOpen(false)}
                className={linkClass}
                activeProps={activeLink}
                activeOptions={{ exact: exact ?? false }}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label(t)}
              </Link>
            ) : (
              <span
                key={label(t)}
                className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sidebar-foreground/60"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 leading-tight">
                  {label(t)}
                  <span className="block text-[0.7rem] font-semibold">Próximamente</span>
                </span>
              </span>
            ),
          )}
        </nav>

        {me && (
          <div className="mt-auto grid gap-2 border-t border-white/10 pt-3">
            <Link
              to="/perfil"
              onClick={() => setOpen(false)}
              className={cn(linkClass, "items-start")}
              activeProps={activeLink}
            >
              <UserRound className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{me.fullName}</span>
                <span className="block text-xs opacity-80">{ROLE_LABELS[me.role]} · Mi perfil</span>
              </span>
            </Link>
            <SignOutButton
              variant="ghost"
              size="sm"
              className="justify-start text-sidebar-foreground hover:bg-sidebar-muted hover:text-white"
            />
          </div>
        )}
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          tabIndex={-1}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-card px-4 py-3.5 md:px-7">
          <button
            ref={openRef}
            type="button"
            className="grid size-10 shrink-0 place-items-center rounded-md border border-border md:hidden"
            onClick={() => setOpen(true)}
            aria-label="Abrir menú"
            aria-expanded={open}
            aria-controls="menu-principal"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {institution?.name ?? "ZYNEX Académico"}
            {title && (
              <>
                {" / "}
                <b className="text-foreground">{title}</b>
              </>
            )}
          </span>
          {me && <NotificationBell />}
        </header>
        <main id="contenido" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 md:px-7 md:py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
