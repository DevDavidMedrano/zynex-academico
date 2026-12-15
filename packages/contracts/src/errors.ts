import { z } from "zod";

/** Formato único de error de la API (AGENTS.md §5). `code` es estable en inglés; `message` va en español. */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
