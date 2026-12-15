import type { Assignment } from "../../assignments";
import { decideSubmission } from "../../submissions";
import type { ExamSubmission } from "./ports/collaborators.port";

/**
 * ¿Puede el alumno iniciar un intento ahora? Reglas de entrega de la beta (disponible desde, exento, intentos, fecha límite,
 * tardías, cierre). En exámenes no hay corrección y una nota previa no impide otro intento (cuenta el mejor).
 */
export function decideStart(a: Assignment, s: ExamSubmission | undefined, now: Date) {
  const policySubmission = s
    ? {
        status: s.status === "exempt" ? ("exempt" as const) : ("submitted" as const),
        versions: s.versions,
        revision: null,
      }
    : null;
  const d = decideSubmission({ ...a, submissionModes: ["quiz"] }, policySubmission, now);
  return d.allowed
    ? { allowed: true as const, late: d.late }
    : { allowed: false as const, reason: d.reason, message: d.message };
}
