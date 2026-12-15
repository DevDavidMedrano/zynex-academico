import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type AssignmentBody,
  AssignmentSchema,
  DownloadUrlSchema,
  ReceiptSchema,
  RosterSchema,
  StudentAssignmentSchema,
  StudentAssignmentSummarySchema,
  type SubmissionContent,
  TeacherAssignmentSummarySchema,
  TeacherSubmissionSchema,
} from "@zynex/contracts";
import { z } from "zod";
import { apiGet, apiSend } from "@/lib/api-client";

export type PublicationFilter = "" | "draft" | "scheduled" | "published";

export const courseworkKeys = {
  assignments: ["assignments"] as const,
  assignmentList: (courseId: string, publication: PublicationFilter) =>
    ["assignments", "list", courseId, publication] as const,
  assignment: (id: string) => ["assignments", "detail", id] as const,
  roster: (id: string) => ["assignments", "roster", id] as const,
  submission: (id: string) => ["submissions", id] as const,
  myAssignments: ["my-assignments"] as const,
  myAssignmentList: (courseId: string) => ["my-assignments", "list", courseId] as const,
  myAssignment: (id: string) => ["my-assignments", "detail", id] as const,
};

const query = (params: Record<string, string>) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ""));
  const text = search.toString();
  return text ? `?${text}` : "";
};

// ---------- Docente ----------

export function useTeacherAssignments(courseId = "", publication: PublicationFilter = "") {
  return useQuery({
    queryKey: courseworkKeys.assignmentList(courseId, publication),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/assignments${query({ courseId, publication })}`, z.array(TeacherAssignmentSummarySchema), {
        signal,
      }),
  });
}

export function useAssignment(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: courseworkKeys.assignment(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/assignments/${id}`, AssignmentSchema, { signal }),
    enabled: options.enabled ?? true,
  });
}

export function useRoster(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: courseworkKeys.roster(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/assignments/${id}/roster`, RosterSchema, { signal }),
    enabled: options.enabled ?? true,
  });
}

export function useAssignmentMutations() {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: courseworkKeys.assignments });
  return {
    save: useMutation({
      mutationFn: ({ id, body }: { id?: string; body: AssignmentBody }) =>
        id
          ? apiSend("PUT", `/api/v1/assignments/${id}`, body, AssignmentSchema)
          : apiSend("POST", "/api/v1/assignments", body, AssignmentSchema),
      onSuccess: async (saved) => {
        queryClient.setQueryData(courseworkKeys.assignment(saved.id), saved);
        await invalidate();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/assignments/${id}`),
      onSuccess: async (_data, id) => {
        queryClient.removeQueries({ queryKey: courseworkKeys.assignment(id) });
        await invalidate();
      },
    }),
    setExemption: useMutation({
      mutationFn: ({ id, studentId, exempt }: { id: string; studentId: string; exempt: boolean }) =>
        apiSend("POST", `/api/v1/assignments/${id}/exemptions`, { studentId, exempt }),
      onSuccess: invalidate,
    }),
  };
}

export function useTeacherSubmission(id: string) {
  return useQuery({
    queryKey: courseworkKeys.submission(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/submissions/${id}`, TeacherSubmissionSchema, { signal }),
  });
}

export function useRequestRevision(submissionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { instructions: string; dueAt: string }) =>
      apiSend("POST", `/api/v1/submissions/${submissionId}/revision`, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: courseworkKeys.submission(submissionId) });
      await queryClient.invalidateQueries({ queryKey: courseworkKeys.assignments });
    },
  });
}

// ---------- Alumno ----------

export function useMyAssignments(courseId = "") {
  return useQuery({
    queryKey: courseworkKeys.myAssignmentList(courseId),
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/my/assignments${query({ courseId })}`, z.array(StudentAssignmentSummarySchema), { signal }),
  });
}

export function useMyAssignment(id: string) {
  return useQuery({
    queryKey: courseworkKeys.myAssignment(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/my/assignments/${id}`, StudentAssignmentSchema, { signal }),
  });
}

export function useSubmissionMutations(assignmentId: string) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: courseworkKeys.myAssignments });
  return {
    saveDraft: useMutation({
      mutationFn: (content: SubmissionContent) =>
        apiSend("PUT", `/api/v1/my/assignments/${assignmentId}/draft`, content),
      onSuccess: invalidate,
    }),
    submit: useMutation({
      mutationFn: ({ content, idempotencyKey }: { content: SubmissionContent; idempotencyKey: string }) =>
        apiSend("POST", `/api/v1/my/assignments/${assignmentId}/submissions`, content, ReceiptSchema, {
          headers: { "Idempotency-Key": idempotencyKey },
        }),
      onSuccess: invalidate,
    }),
  };
}

// ---------- Descargas (URL temporal tras verificar permisos en el servidor) ----------

/**
 * Abre la descarga en una pestaña nueva. La pestaña se abre antes de pedir la URL para que el navegador no la
 * bloquee como ventana emergente; si falla, se cierra y se propaga el error.
 */
export async function openDownload(path: string): Promise<void> {
  const tab = window.open("about:blank", "_blank");
  try {
    const { url } = await apiGet(path, DownloadUrlSchema);
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
