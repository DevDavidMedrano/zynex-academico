import { type Assignment, type Grade, type GradeBody, GradeBodySchema, QualitativeLevelSchema } from "@zynex/contracts";
import { z } from "zod";

/**
 * Valores del panel de calificación. Los números se capturan como texto para distinguir «vacío» de 0
 * (un cero es explícito; un campo vacío no se convierte en cero).
 */
export interface GradeFormValues {
  points: string;
  qualitativeLevel: string;
  /** Un valor por criterio, en el orden de la rúbrica. */
  rubric: string[];
  feedback: string;
  privateNote: string;
}

export type GradedAssignment = Pick<Assignment, "id" | "evaluation" | "maxPoints" | "rubric">;

const toNumber = (v: string) => (v.trim() === "" ? Number.NaN : Number(v.replace(",", ".")));

/** Tope de entrada; el servidor vuelve a validar y recorta con las mismas reglas. */
function checkRange(ctx: z.RefinementCtx, path: string[], raw: string, max: number, empty: string) {
  const n = toNumber(raw);
  if (Number.isNaN(n)) {
    ctx.addIssue({ code: "custom", path, message: raw.trim() === "" ? empty : "Escribe un número." });
    return;
  }
  if (n < 0 || n > max) ctx.addIssue({ code: "custom", path, message: `Debe estar entre 0 y ${max}.` });
}

/**
 * Esquema según el tipo de evaluación de la actividad. La salida es un `GradeBody` sin `publish`
 * (lo decide el botón) validado con `GradeBodySchema`, el mismo que usa el servidor.
 */
export function makeGradeFormSchema(assignment: GradedAssignment, studentId: string) {
  const criteria = assignment.rubric ?? [];
  return z
    .object({
      points: z.string(),
      qualitativeLevel: z.string(),
      rubric: z.array(z.string()),
      feedback: z.string().max(5000, "Máximo 5000 caracteres."),
      privateNote: z.string().max(5000, "Máximo 5000 caracteres."),
    })
    .superRefine((v, ctx) => {
      if (assignment.evaluation === "rubric") {
        criteria.forEach((c, i) => {
          checkRange(ctx, ["rubric", String(i)], v.rubric[i] ?? "", c.max, "Falta el puntaje de este criterio.");
        });
      } else if (assignment.evaluation === "qualitative") {
        if (!QualitativeLevelSchema.safeParse(v.qualitativeLevel).success) {
          ctx.addIssue({ code: "custom", path: ["qualitativeLevel"], message: "Elige un nivel de logro." });
        }
      } else {
        checkRange(ctx, ["points"], v.points, assignment.maxPoints, "Escribe los puntos obtenidos.");
      }
    })
    .transform((v, ctx): Omit<GradeBody, "publish"> => {
      const body = {
        assignmentId: assignment.id,
        studentId,
        feedback: v.feedback.trim(),
        privateNote: v.privateNote.trim(),
        ...(assignment.evaluation === "rubric"
          ? { rubricScores: Object.fromEntries(criteria.map((c, i) => [c.id, toNumber(v.rubric[i] ?? "")])) }
          : assignment.evaluation === "qualitative"
            ? { qualitativeLevel: QualitativeLevelSchema.parse(v.qualitativeLevel) }
            : { points: toNumber(v.points) }),
      };
      const parsed = GradeBodySchema.safeParse({ ...body, publish: false });
      if (parsed.success) return body;
      for (const i of parsed.error.issues) {
        const [head, key] = i.path.map(String);
        const index = criteria.findIndex((c) => c.id === key);
        const path = head === "rubricScores" && index >= 0 ? ["rubric", String(index)] : [head ?? "points"];
        ctx.addIssue({ code: "custom", path, message: i.message });
      }
      return z.NEVER;
    });
}

export function initialGradeValues(assignment: GradedAssignment, grade: Grade | null): GradeFormValues {
  const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));
  return {
    points: grade && assignment.evaluation === "numeric" ? str(grade.points) : "",
    qualitativeLevel: grade?.qualitativeLevel ?? "",
    rubric: (assignment.rubric ?? []).map((c) => str(grade?.rubricScores?.[c.id])),
    feedback: grade?.feedback ?? "",
    privateNote: grade?.privateNote ?? "",
  };
}

/** Suma en vivo de la rúbrica (solo para mostrar; vacíos cuentan como faltantes, no como cero). */
export function rubricLiveTotal(assignment: GradedAssignment, values: string[]) {
  let sum = 0;
  let missing = 0;
  (assignment.rubric ?? []).forEach((c, i) => {
    const n = toNumber(values[i] ?? "");
    if (Number.isNaN(n)) missing += 1;
    else sum += Math.min(Math.max(n, 0), c.max);
  });
  return { sum: Math.round(sum * 1000) / 1000, missing };
}
