import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type GradeBody,
  GradebookSchema,
  GradeLookupSchema,
  GradeSchema,
  InboxSchema,
  MyGradesSchema,
  PublishResultSchema,
  RubricTemplateSchema,
  type Weighting,
  WeightingSchema,
} from "@zynex/contracts";
import { z } from "zod";
import { courseworkKeys } from "@/features/coursework/api/coursework-api";
import { reportsKeys } from "@/features/reports/api/reports-api";
import { apiGet, apiSend } from "@/lib/api-client";

export type InboxStatus = "to_grade" | "draft" | "revision" | "graded" | "all";
export interface InboxFilters {
  courseId?: string;
  assignmentId?: string;
  termId?: string;
  status: InboxStatus;
  q?: string;
  order: "oldest" | "newest";
}

export const gradingKeys = {
  all: ["grading"] as const,
  grade: (assignmentId: string, studentId: string) => ["grading", "grade", assignmentId, studentId] as const,
  inbox: (f: InboxFilters) => ["grading", "inbox", f] as const,
  gradebook: (courseId: string, termId: string) => ["grading", "gradebook", courseId, termId] as const,
  myGrades: (termId: string) => ["grading", "my", termId] as const,
  templates: ["rubric-templates"] as const,
};

const query = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]));
  const text = new URLSearchParams(entries).toString();
  return text ? `?${text}` : "";
};

/** Tras cambiar notas se refrescan bandeja, concentrado, roster, entregas y reportes (todos dependen de ellas). */
function useInvalidateGrades() {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: gradingKeys.all }),
      queryClient.invalidateQueries({ queryKey: courseworkKeys.assignments }),
      queryClient.invalidateQueries({ queryKey: ["submissions"] }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.all }),
    ]);
  };
}

// ---------- Docente ----------

export function useGradeLookup(assignmentId: string, studentId: string) {
  return useQuery({
    queryKey: gradingKeys.grade(assignmentId, studentId),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/grades${query({ assignmentId, studentId })}`, GradeLookupSchema, { signal }),
    enabled: Boolean(assignmentId && studentId),
  });
}

export function useSaveGrade() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateGrades();
  return useMutation({
    mutationFn: (body: GradeBody) => apiSend("PUT", "/api/v1/grades", body, GradeSchema),
    onSuccess: async (grade) => {
      queryClient.setQueryData(gradingKeys.grade(grade.assignmentId, grade.studentId), { grade });
      await invalidate();
    },
  });
}

export function usePublishGrades() {
  const invalidate = useInvalidateGrades();
  return useMutation({
    mutationFn: (gradeIds: string[]) => apiSend("POST", "/api/v1/grades/publish", { gradeIds }, PublishResultSchema),
    onSuccess: invalidate,
  });
}

export function useInbox(f: InboxFilters) {
  return useQuery({
    queryKey: gradingKeys.inbox(f),
    queryFn: ({ signal }) => apiGet(`/api/v1/grading/inbox${query({ ...f })}`, InboxSchema, { signal }),
  });
}

/** `termId` vacío = todo el ciclo. */
export function useGradebook(courseId: string, termId: string) {
  return useQuery({
    queryKey: gradingKeys.gradebook(courseId, termId),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/courses/${courseId}/gradebook${query({ termId })}`, GradebookSchema, { signal }),
    enabled: Boolean(courseId),
  });
}

export function useSaveWeighting(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Weighting) => apiSend("PUT", `/api/v1/courses/${courseId}/weighting`, body, WeightingSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gradingKeys.all }),
  });
}

export function useRubricTemplates() {
  return useQuery({
    queryKey: gradingKeys.templates,
    queryFn: ({ signal }) => apiGet("/api/v1/rubric-templates", z.array(RubricTemplateSchema), { signal }),
  });
}

export function useSaveRubricTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; criteria: { name: string; description: string; max: number }[] }) =>
      apiSend("POST", "/api/v1/rubric-templates", body, RubricTemplateSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: gradingKeys.templates }),
  });
}

// ---------- Alumno (solo notas publicadas) ----------

/** `termId` vacío = todo el ciclo. */
export function useMyGrades(termId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: gradingKeys.myGrades(termId),
    queryFn: ({ signal }) => apiGet(`/api/v1/my/grades${query({ termId })}`, MyGradesSchema, { signal }),
    enabled: options.enabled ?? true,
  });
}
