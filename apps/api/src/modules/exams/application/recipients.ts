import type { Assignment } from "../../assignments";

/** Con «alumnos específicos», solo los elegidos (la lista de inscritos ya la filtró el módulo de actividades). */
export const isRecipientOf = (a: Pick<Assignment, "recipients">, studentId: string) =>
  a.recipients.mode === "group" || a.recipients.studentIds.includes(studentId);
