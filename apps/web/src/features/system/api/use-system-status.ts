import { useQuery } from "@tanstack/react-query";
import { HealthResponseSchema, ReadinessResponseSchema } from "@zynex/contracts";
import { apiGet } from "@/lib/api-client";

export const systemKeys = {
  all: ["system"] as const,
  health: () => [...systemKeys.all, "health"] as const,
  readiness: () => [...systemKeys.all, "readiness"] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: systemKeys.health(),
    queryFn: ({ signal }) => apiGet("/api/v1/health", HealthResponseSchema, { signal }),
  });
}

export function useReadiness() {
  return useQuery({
    queryKey: systemKeys.readiness(),
    queryFn: ({ signal }) => apiGet("/api/v1/ready", ReadinessResponseSchema, { acceptStatuses: [503], signal }),
    refetchInterval: 15_000,
  });
}
