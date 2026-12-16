import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CourseAttendanceSchema, MyAttendanceSchema, type RollCallBody, RollCallSchema } from "@zynex/contracts";
import { apiGet, apiSend } from "@/lib/api-client";

export const attendanceKeys = {
  all: ["attendance"] as const,
  rollCall: (courseId: string, date: string) => ["attendance", "roll-call", courseId, date] as const,
  course: (courseId: string, termId: string) => ["attendance", "course", courseId, termId] as const,
  mine: (termId: string) => ["attendance", "mine", termId] as const,
};

/** «all» = todo el ciclo; cadena vacía = periodo actual (el servidor lo resuelve). */
const termQuery = (termId: string) => (termId ? `?termId=${encodeURIComponent(termId)}` : "");

export function useRollCall(courseId: string, date: string) {
  return useQuery({
    queryKey: attendanceKeys.rollCall(courseId, date),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/courses/${courseId}/attendance/roll-call?date=${date}`, RollCallSchema, { signal }),
    enabled: Boolean(courseId && date),
  });
}

export function useSaveRollCall(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: RollCallBody) => apiSend("PUT", `/api/v1/courses/${courseId}/attendance/roll-call`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
  });
}

export function useCourseAttendance(courseId: string, termId: string) {
  return useQuery({
    queryKey: attendanceKeys.course(courseId, termId),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/courses/${courseId}/attendance${termQuery(termId)}`, CourseAttendanceSchema, { signal }),
    enabled: Boolean(courseId),
  });
}

export function useMyAttendance(termId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: attendanceKeys.mine(termId),
    queryFn: ({ signal }) => apiGet(`/api/v1/my/attendance${termQuery(termId)}`, MyAttendanceSchema, { signal }),
    enabled: options.enabled ?? true,
  });
}
