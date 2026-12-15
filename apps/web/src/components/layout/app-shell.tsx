import { Link, Outlet } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  Home,
  Menu,
  MessageSquare,
  Settings,
  Star,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Menú del docente según la beta. Las secciones se habilitan en la fase indicada. */
const NAV = [
  { label: "Inicio", icon: Home, to: "/", phase: 0 },
  { label: "Mis grupos", icon: Users, phase: 1 },
  { label: "Actividades", icon: BookOpen, phase: 2 },
  { label: "Exámenes", icon: GraduationCap, phase: 4 },
  { label: "Evaluaciones", icon: ClipboardCheck, phase: 3 },
  { label: "Calificaciones", icon: Star, phase: 3 },
  { label: "Asistencia", icon: UserCheck, phase: 5 },
  { label: "Calendario", icon: CalendarDays, phase: 5 },
  { label: "Reportes", icon: BarChart3, phase: 5 },
  { label: "Avisos y mensajes", icon: MessageSquare, phase: 5 },
  { label: "Configuración", icon: Settings, phase: 1 },
] as const;

export function AppShell() {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[250px_1fr]">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:font-bold"
      >
        Saltar al contenido
      </a>

      <aside
        aria-label="Menú principal"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-sidebar px-3.5 py-5 text-white transition-transform md:sticky md:top-0 md:h-screen md:w-auto md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-2 pb-5">
          <Link to="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
            <img src="/logo-zynex.jpeg" alt="" className="size-10 rounded-md object-cover" />
            <span className="leading-tight">
              <span className="block text-lg font-extrabold tracking-[0.12em]">
                ZYNE<span className="text-primary">X</span>
              </span>
              <span className="block text-[0.7rem] tracking-[0.14em] text-sidebar-foreground/70">ACADÉMICO · v1.0</span>
            </span>
          </Link>
          <button
            type="button"
            className="rounded-md p-1.5 md:hidden"
            onClick={() => setOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="grid gap-1 overflow-y-auto">
          {NAV.map(({ label, icon: Icon, phase, ...rest }) =>
            "to" in rest ? (
              <Link
                key={label}
                to={rest.to}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-md px-3 py-2.5 font-medium text-sidebar-foreground hover:bg-sidebar-muted hover:text-white"
                activeProps={{ className: "!bg-primary !text-primary-foreground font-bold", "aria-current": "page" }}
                activeOptions={{ exact: true }}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Link>
            ) : (
              <span
                key={label}
                className="flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sidebar-foreground/45"
                title={`Disponible en la fase ${phase}`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
                <span className="ml-auto rounded bg-sidebar-muted px-1.5 text-[0.65rem] font-bold">F{phase}</span>
              </span>
            ),
          )}
        </nav>

        <p className="mt-auto border-t border-white/10 px-2 pt-3 text-xs text-sidebar-foreground/60">
          Entorno de desarrollo · datos ficticios
        </p>
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-card px-4 py-3.5 md:px-7">
          <button
            type="button"
            className="grid size-10 place-items-center rounded-md border border-border md:hidden"
            onClick={() => setOpen(true)}
            aria-label="Abrir menú"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <span className="text-sm text-muted-foreground">
            Colegio Demo Zynex / <b className="text-foreground">Inicio</b>
          </span>
        </header>
        <main id="contenido" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 md:px-7 md:py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
