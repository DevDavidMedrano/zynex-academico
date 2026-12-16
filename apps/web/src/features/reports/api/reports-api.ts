import { useQuery } from "@tanstack/react-query";
import { FollowUpReportSchema, TeacherDashboardSchema } from "@zynex/contracts";
import { apiGet } from "@/lib/api-client";
import { searchString } from "@/lib/download";

/** Filtros del reporte; `termId` vacío = periodo actual, «all» = todo el ciclo. */
export interface FollowUpFilters {
  courseId: string;
  termId: string;
  onlyAtRisk: boolean;
}

export const reportsKeys = {
  all: ["reports"] as const,
  followUp: (f: FollowUpFilters) => ["reports", "follow-up", f] as const,
  dashboard: ["reports", "dashboard"] as const,
};

export const followUpQuery = (f: FollowUpFilters) =>
  searchString({ courseId: f.courseId, termId: f.termId, onlyAtRisk: f.onlyAtRisk ? "true" : undefined });

export function useFollowUpReport(filters: FollowUpFilters) {
  return useQuery({
    queryKey: reportsKeys.followUp(filters),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/reports/follow-up${followUpQuery(filters)}`, FollowUpReportSchema, { signal }),
    placeholderData: (previous) => previous,
  });
}

export function useTeacherDashboard() {
  return useQuery({
    queryKey: reportsKeys.dashboard,
    queryFn: ({ signal }) => apiGet("/api/v1/reports/dashboard", TeacherDashboardSchema, { signal }),
  });
}
