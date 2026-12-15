import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CourseDetailSchema, CourseSchema, GroupSchema, SubjectSchema } from "@zynex/contracts";
import { z } from "zod";
import { apiGet, apiSend } from "@/lib/api-client";

export const academicKeys = {
  groups: ["groups"] as const,
  subjects: ["subjects"] as const,
  courses: ["courses"] as const,
  course: (id: string) => ["courses", id] as const,
};

export type CatalogKind = "groups" | "subjects";

const CATALOG_SCHEMAS = { groups: z.array(GroupSchema), subjects: z.array(SubjectSchema) } as const;

export function useCatalog(kind: CatalogKind) {
  return useQuery({
    queryKey: academicKeys[kind],
    queryFn: ({ signal }) => apiGet(`/api/v1/${kind}`, CATALOG_SCHEMAS[kind], { signal }),
  });
}

/** Alta, renombrado y borrado de grupos o materias. Invalidan también las clases (muestran sus nombres). */
export function useCatalogMutations(kind: CatalogKind) {
  const queryClient = useQueryClient();
  const onSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: academicKeys[kind] });
    await queryClient.invalidateQueries({ queryKey: academicKeys.courses });
  };
  return {
    create: useMutation({
      mutationFn: (name: string) => apiSend("POST", `/api/v1/${kind}`, { name }),
      onSuccess,
    }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: string; name: string }) => apiSend("PATCH", `/api/v1/${kind}/${id}`, { name }),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/${kind}/${id}`),
      onSuccess,
    }),
  };
}

export function useCourses() {
  return useQuery({
    queryKey: academicKeys.courses,
    queryFn: ({ signal }) => apiGet("/api/v1/courses", z.array(CourseSchema), { signal }),
  });
}

export function useCourse(id: string) {
  return useQuery({
    queryKey: academicKeys.course(id),
    queryFn: ({ signal }) => apiGet(`/api/v1/courses/${id}`, CourseDetailSchema, { signal }),
  });
}

export function useCourseMutations() {
  const queryClient = useQueryClient();
  // Las clases cambian los contadores de grupos y materias.
  const onSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: academicKeys.courses });
    await queryClient.invalidateQueries({ queryKey: academicKeys.groups });
    await queryClient.invalidateQueries({ queryKey: academicKeys.subjects });
  };
  return {
    create: useMutation({
      mutationFn: (body: { subjectId: string; groupId: string; teacherId: string }) =>
        apiSend("POST", "/api/v1/courses", body),
      onSuccess,
    }),
    changeTeacher: useMutation({
      mutationFn: ({ id, teacherId }: { id: string; teacherId: string }) =>
        apiSend("PATCH", `/api/v1/courses/${id}`, { teacherId }),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/courses/${id}`),
      onSuccess: async (_data, id) => {
        queryClient.removeQueries({ queryKey: academicKeys.course(id) });
        await onSuccess();
      },
    }),
    enroll: useMutation({
      mutationFn: ({ id, studentIds }: { id: string; studentIds: string[] }) =>
        apiSend("POST", `/api/v1/courses/${id}/enrollments`, { studentIds }),
      onSuccess,
    }),
    unenroll: useMutation({
      mutationFn: ({ id, studentId }: { id: string; studentId: string }) =>
        apiSend("DELETE", `/api/v1/courses/${id}/enrollments/${studentId}`),
      onSuccess,
    }),
  };
}
