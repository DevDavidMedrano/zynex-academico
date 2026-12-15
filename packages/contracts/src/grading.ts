import { z } from "zod";

/** Escala institucional de calificación (AGENTS.md §16). */
export const GradeScaleSchema = z.union([z.literal(10), z.literal(100)]);
export type GradeScale = z.infer<typeof GradeScaleSchema>;
