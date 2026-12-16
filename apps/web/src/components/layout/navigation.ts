import type { LinkProps } from "@tanstack/react-router";
import type { Role } from "@zynex/contracts";
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileUp,
  GraduationCap,
  Home,
  Layers,
  type LucideIcon,
  Megaphone,
  MessageSquare,
  Presentation,
  Settings,
  Star,
  UserCheck,
  Users,
} from "lucide-react";
import type { Terminology } from "@/features/institution/lib/terminology";

export interface NavItem {
  label: (t: Terminology) => string;
  icon: LucideIcon;
  /** Sin `to`, la sección aún no existe y se muestra como «Próximamente». */
  to?: LinkProps["to"];
  exact?: boolean;
}

const home: NavItem = { label: () => "Inicio", icon: Home, to: "/", exact: true };

/** Menú lateral según el rol (la beta define las secciones). Un elemento sin `to` se muestra como «Próximamente». */
export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  institution_admin: [
    home,
    { label: () => "Usuarios", icon: Users, to: "/usuarios" },
    { label: (t) => `${t.groups} y materias`, icon: Layers, to: "/grupos-materias" },
    { label: () => "Clases", icon: Presentation, to: "/clases" },
    { label: () => "Importar", icon: FileUp, to: "/importar" },
    { label: () => "Avisos", icon: Megaphone, to: "/avisos" },
    { label: () => "Configuración", icon: Settings, to: "/configuracion" },
    { label: () => "Estado del sistema", icon: Activity, to: "/sistema" },
  ],
  teacher: [
    home,
    { label: (t) => `Mis ${t.groups.toLowerCase()}`, icon: Users, to: "/mis-grupos" },
    { label: () => "Actividades", icon: BookOpen, to: "/actividades" },
    { label: () => "Exámenes", icon: GraduationCap, to: "/examenes" },
    { label: () => "Evaluaciones", icon: ClipboardCheck, to: "/evaluaciones" },
    { label: () => "Calificaciones", icon: Star, to: "/calificaciones" },
    { label: () => "Asistencia", icon: UserCheck, to: "/asistencia" },
    { label: () => "Avisos y mensajes", icon: MessageSquare, to: "/avisos" },
    { label: () => "Calendario", icon: CalendarDays, to: "/calendario" },
    { label: () => "Reportes", icon: BarChart3, to: "/reportes" },
  ],
  student: [
    home,
    { label: () => "Mis materias", icon: BookOpen, to: "/mis-materias" },
    { label: () => "Actividades", icon: ClipboardCheck, to: "/mis-actividades" },
    { label: () => "Exámenes", icon: GraduationCap, to: "/mis-examenes" },
    { label: () => "Calificaciones", icon: Star, to: "/mis-calificaciones" },
    { label: () => "Asistencia", icon: UserCheck, to: "/mi-asistencia" },
    { label: () => "Avisos y mensajes", icon: MessageSquare, to: "/avisos" },
    { label: () => "Calendario", icon: CalendarDays, to: "/calendario" },
  ],
  platform_admin: [home],
};
