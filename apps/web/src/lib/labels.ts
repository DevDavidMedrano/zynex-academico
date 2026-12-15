import type { Role } from "@zynex/contracts";

/** Nombres de los roles en la interfaz. */
export const ROLE_LABELS: Record<Role, string> = {
  student: "Alumno",
  teacher: "Docente",
  institution_admin: "Administrador",
  platform_admin: "Administrador de plataforma",
};

/** Roles que el administrador de la escuela puede asignar, en el orden en que se muestran. */
export const ASSIGNABLE_ROLES = ["student", "teacher", "institution_admin"] as const;
