import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AttemptReceiptSchema,
  AttemptReviewSchema,
  type ExamBody,
  ExamResultsSchema,
  StudentExamSchema,
  StudentExamSummarySchema,
  TeacherExamSchema,
  TeacherExamSummarySchema,
} from "@zynex/contracts";
import { z } from "zod";
import { courseworkKeys } from "@/features/coursework/api/coursework-api";
import { gradingKeys } from "@/features/grading/api/grading-api";
import { apiGet, apiSend } from "@/lib/api-client";

/** Respuesta del alumno: id de opción (única), ids (múltiple) o texto (abierta). */
export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue>;

export const examKeys = {
  all: ["exams"] as const,
  list: (courseId: string) => ["exams", "list", courseId] as const,
  detail: (id: string) => ["exams", "detail", id] as const,
  results: (id: string) => ["exams", "results", id] as const,
  attempt: (id: string) => ["exams", "attempt", id] as const,
  mine: ["my-exams"] as const,
  myDetail: (id: string) => ["my-exams", "detail", id] as const,
};

// ---------- Docente ----------

export function useTeacherExams(courseId = "") {
  return useQuery({
    queryKey: examKeys.list(courseId),
    queryFn: ({ signal }) =>
      apiGet(
        `/api/v1/exams${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ""}`,
        z.array(TeacherExamSummarySchema),
        { signal },
      ),
  });
}

export function useTeacherExam(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: examKeys.detail(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/exams/${id}`, TeacherExamSchema, { signal }),
    enabled: options.enabled ?? true,
  });
}

export function useExamResults(id: string) {
  return useQuery({
    queryKey: examKeys.results(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/exams/${id}/results`, ExamResultsSchema, { signal }),
  });
}

export function useAttemptReview(id: string) {
  return useQuery({
    queryKey: examKeys.attempt(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/exam-attempts/${id}`, AttemptReviewSchema, { signal }),
  });
}

/** Un examen también es una actividad: se refrescan actividades, notas y exámenes. */
function useInvalidateExams() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: examKeys.all }),
      queryClient.invalidateQueries({ queryKey: courseworkKeys.assignments }),
      queryClient.invalidateQueries({ queryKey: gradingKeys.all }),
    ]);
}

export function useExamMutations() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateExams();
  return {
    save: useMutation({
      mutationFn: ({ id, body }: { id?: string; body: ExamBody }) =>
        id
          ? apiSend("PUT", `/api/v1/exams/${id}`, body, TeacherExamSchema)
          : apiSend("POST", "/api/v1/exams", body, TeacherExamSchema),
      onSuccess: async (saved) => {
        queryClient.setQueryData(examKeys.detail(saved.assignment.id), saved);
        await invalidate();
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/exams/${id}`),
      onSuccess: async (_data, id) => {
        queryClient.removeQueries({ queryKey: examKeys.detail(id) });
        await invalidate();
      },
    }),
  };
}

export interface ReviewBody {
  scores: Record<string, number>;
  feedback: string;
  privateNote: string;
  publish: boolean;
}

export function useReviewAttempt(attemptId: string) {
  const invalidate = useInvalidateExams();
  return useMutation({
    mutationFn: (body: ReviewBody) => apiSend("PUT", `/api/v1/exam-attempts/${attemptId}/review`, body),
    onSuccess: invalidate,
  });
}

// ---------- Alumno ----------

export function useMyExams() {
  return useQuery({
    queryKey: examKeys.mine,
    queryFn: ({ signal }) => apiGet("/api/v1/my/exams", z.array(StudentExamSummarySchema), { signal }),
  });
}

export function useMyExam(id: string) {
  return useQuery({
    queryKey: examKeys.myDetail(id),
    // `receivedAt` (reloj monótono del navegador) permite calcular el tiempo restante con la hora del servidor:
    // fin − (serverNow + tiempo transcurrido desde la respuesta), sin depender del reloj del equipo.
    queryFn: async ({ signal }) => {
      const exam = await apiGet(`/api/v1/my/exams/${id}`, StudentExamSchema, { signal });
      return { ...exam, receivedAt: performance.now() };
    },
    // Mientras se presenta no se vuelve a pedir solo: el reloj y las respuestas los controla la pantalla.
    refetchOnWindowFocus: false,
  });
}

/** Tras iniciar, enviar o agotar el tiempo: examen, lista, actividades y calificaciones del alumno. */
export function useInvalidateMyExam(examId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: examKeys.myDetail(examId) }),
      queryClient.invalidateQueries({ queryKey: examKeys.mine }),
      queryClient.invalidateQueries({ queryKey: courseworkKeys.myAssignments }),
      queryClient.invalidateQueries({ queryKey: gradingKeys.all }),
    ]);
}

export function useStartAttempt(examId: string) {
  const invalidate = useInvalidateMyExam(examId);
  return useMutation({
    mutationFn: () => apiSend("POST", `/api/v1/my/exams/${examId}/attempts`, {}, z.object({ attemptId: z.string() })),
    onSuccess: invalidate,
  });
}

export function saveAnswers(attemptId: string, answers: Answers) {
  return apiSend(
    "PUT",
    `/api/v1/my/exam-attempts/${attemptId}/answers`,
    { answers },
    z.object({ savedAt: z.iso.datetime() }),
  );
}

export function submitAttempt(attemptId: string) {
  return apiSend("POST", `/api/v1/my/exam-attempts/${attemptId}/submit`, {}, AttemptReceiptSchema);
}
