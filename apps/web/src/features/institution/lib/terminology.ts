import type { EducationLevel, GradeScale, InstitutionSettings } from "@zynex/contracts";

/** Palabras de la interfaz que dependen de la institución (AGENTS.md §14.6). */
export interface Terminology {
  group: string;
  groups: string;
  /** «grupo» / «sección» en minúsculas, para usar dentro de una frase. */
  groupLower: string;
  term: string;
  terms: string;
  termLower: string;
  /** Escala para mostrar, por ejemplo «0–10». */
  scale: string;
}

const LEVEL_WORDS: Record<EducationLevel, { group: [string, string]; term: [string, string] }> = {
  primary: { group: ["Grupo", "Grupos"], term: ["Bimestre", "Bimestres"] },
  secondary: { group: ["Grupo", "Grupos"], term: ["Parcial", "Parciales"] },
  university: { group: ["Sección", "Secciones"], term: ["Periodo", "Periodos"] },
};

export const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  primary: "Primaria",
  secondary: "Secundaria / Preparatoria",
  university: "Universidad",
};

export function scaleLabel(scale: GradeScale): string {
  return `0–${scale}`;
}

/** Sin configuración cargada se usan palabras neutras (nunca una escala fija). */
export function getTerminology(settings: Pick<InstitutionSettings, "educationLevel" | "gradeScale"> | undefined) {
  const words = settings ? LEVEL_WORDS[settings.educationLevel] : null;
  const [group, groups] = words?.group ?? ["Grupo", "Grupos"];
  const [term, terms] = words?.term ?? ["Periodo", "Periodos"];
  return {
    group,
    groups,
    groupLower: group.toLowerCase(),
    term,
    terms,
    termLower: term.toLowerCase(),
    scale: settings ? scaleLabel(settings.gradeScale) : "",
  } satisfies Terminology;
}
