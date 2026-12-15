import type { GradeView } from "./ports/collaborators.port";

/**
 * Información de nota para el estado del alumno. Una nota atrasada (versión posterior) sigue contando (decisión del
 * usuario) pero el estado vuelve a «entregada» hasta recalificar; un exento nunca muestra nota.
 */
export function gradeInfo(view: GradeView | undefined, { includeDrafts }: { includeDrafts: boolean }) {
  if (!view || view.exempt || view.stale || (!view.published && !includeDrafts)) {
    return { hasGrade: false, published: false };
  }
  return { hasGrade: true, published: view.published };
}

/** Hay una nota vigente (borrador o publicada, también registro manual): bloquea reenviar salvo corrección. */
export const hasCurrentGrade = (view: GradeView | undefined) => !!view && !view.exempt && !view.stale;
