import type { ImportKind } from "@zynex/contracts";
import type { Terminology } from "@/features/institution/lib/terminology";

/** Encabezado del CSV (en español, como lo escribe la escuela) → clave del contrato (en inglés). */
export interface ImportColumn {
  header: string;
  key: string;
  label: string;
}

export interface ImportKindInfo {
  title: string;
  description: (t: Terminology) => string;
  columns: readonly ImportColumn[];
  example: readonly (readonly string[])[];
}

export const IMPORT_KINDS: Record<ImportKind, ImportKindInfo> = {
  users: {
    title: "Usuarios",
    description: () => "Alumnos, docentes y administradores. Se generan contraseñas temporales.",
    columns: [
      { header: "matricula", key: "username", label: "Matrícula" },
      { header: "nombre", key: "fullName", label: "Nombre" },
      { header: "rol", key: "role", label: "Rol" },
    ],
    example: [
      ["ZX-2026-0101", "Ana López Pérez", "alumno"],
      ["DOC-0300", "Carlos Gómez Ruiz", "docente"],
    ],
  },
  courses: {
    title: "Clases",
    description: (t) =>
      `Materia, ${t.groupLower} y docente (número de empleado). Crea las materias y ${t.groups.toLowerCase()} que falten.`,
    columns: [
      { header: "materia", key: "subject", label: "Materia" },
      { header: "grupo", key: "group", label: "Grupo" },
      { header: "docente", key: "teacher", label: "Docente" },
    ],
    example: [
      ["Matemáticas", "A", "DOC-0142"],
      ["Historia", "B", "DOC-0157"],
    ],
  },
  enrollments: {
    title: "Inscripciones",
    description: () => "Inscribe alumnos (por matrícula) en clases que ya existen.",
    columns: [
      { header: "matricula", key: "username", label: "Matrícula" },
      { header: "materia", key: "subject", label: "Materia" },
      { header: "grupo", key: "group", label: "Grupo" },
    ],
    example: [
      ["ZX-2026-0001", "Matemáticas", "A"],
      ["ZX-2026-0002", "Matemáticas", "A"],
    ],
  },
};
