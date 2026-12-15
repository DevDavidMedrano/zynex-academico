import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { InstitutionSettingsSchema, type TermBody, TermSchema, type UpdateInstitutionBody } from "@zynex/contracts";
import { z } from "zod";
import { apiGet, apiSend } from "@/lib/api-client";

export const institutionKeys = {
  settings: ["institution"] as const,
  terms: ["institution", "terms"] as const,
};

export function useInstitution() {
  return useQuery({
    queryKey: institutionKeys.settings,
    queryFn: ({ signal }) => apiGet("/api/v1/institution", InstitutionSettingsSchema, { signal }),
    staleTime: 5 * 60_000,
  });
}

export function useUpdateInstitution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateInstitutionBody) =>
      apiSend("PATCH", "/api/v1/institution", body, InstitutionSettingsSchema),
    onSuccess: (data) => queryClient.setQueryData(institutionKeys.settings, data),
  });
}

export function useTerms() {
  return useQuery({
    queryKey: institutionKeys.terms,
    queryFn: ({ signal }) => apiGet("/api/v1/terms", z.array(TermSchema), { signal }),
    staleTime: 5 * 60_000,
  });
}

/** Alta, edición y borrado de periodos. Todas invalidan periodos y configuración (periodo actual). */
export function useTermMutations() {
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: institutionKeys.settings });
  return {
    create: useMutation({
      mutationFn: (body: TermBody) => apiSend("POST", "/api/v1/terms", body, TermSchema),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: string; body: TermBody }) =>
        apiSend("PUT", `/api/v1/terms/${id}`, body, TermSchema),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/terms/${id}`),
      onSuccess,
    }),
  };
}
