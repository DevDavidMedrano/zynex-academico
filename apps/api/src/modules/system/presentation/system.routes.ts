import { createRoute } from "@hono/zod-openapi";
import { HealthResponseSchema, ReadinessResponseSchema } from "@zynex/contracts";
import { createRouter } from "../../../presentation/http/create-router";
import type { Clock } from "../../../shared/kernel/clock";
import type { CheckReadinessUseCase } from "../application/check-readiness.use-case";

interface SystemRoutesDeps {
  checkReadiness: CheckReadinessUseCase;
  clock: Clock;
  version: string;
}

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["Sistema"],
  summary: "La API está viva",
  responses: {
    200: { description: "La API responde", content: { "application/json": { schema: HealthResponseSchema } } },
  },
});

const readyRoute = createRoute({
  method: "get",
  path: "/ready",
  tags: ["Sistema"],
  summary: "La API y sus dependencias están listas",
  responses: {
    200: { description: "Todo listo", content: { "application/json": { schema: ReadinessResponseSchema } } },
    503: {
      description: "Alguna dependencia no responde",
      content: { "application/json": { schema: ReadinessResponseSchema } },
    },
  },
});

export function createSystemRoutes({ checkReadiness, clock, version }: SystemRoutesDeps) {
  return createRouter()
    .openapi(healthRoute, (c) =>
      c.json({ status: "ok" as const, service: "zynex-api", version, time: clock.now().toISOString() }, 200),
    )
    .openapi(readyRoute, async (c) => {
      const report = await checkReadiness.execute();
      return report.status === "ok" ? c.json(report, 200) : c.json(report, 503);
    });
}
