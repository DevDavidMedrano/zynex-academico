import { z } from "@hono/zod-openapi";

/** Respuesta JSON para createRoute. */
export const jsonResponse = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

/** Cuerpo JSON obligatorio para createRoute. */
export const jsonBody = <T extends z.ZodType>(schema: T) => ({
  content: { "application/json": { schema } },
  required: true,
});

/** Todos los identificadores son UUID: un valor con otro formato es 422, no un error de base de datos. */
export const IdParams = z.object({ id: z.uuid() });
