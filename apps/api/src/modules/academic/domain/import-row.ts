export type ImportableRole = "student" | "teacher" | "institution_admin";

const ROLE_ALIASES: Record<string, ImportableRole> = {
  alumno: "student",
  alumna: "student",
  estudiante: "student",
  student: "student",
  docente: "teacher",
  maestro: "teacher",
  maestra: "teacher",
  profesor: "teacher",
  profesora: "teacher",
  teacher: "teacher",
  administrador: "institution_admin",
  administradora: "institution_admin",
  admin: "institution_admin",
};

/** Interpreta la columna «rol» del archivo de la escuela (sin importar mayúsculas ni acentos). */
export function parseRoleLabel(raw: string): ImportableRole | null {
  const key = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
  return ROLE_ALIASES[key] ?? null;
}
