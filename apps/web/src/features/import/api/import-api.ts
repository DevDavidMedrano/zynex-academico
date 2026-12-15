import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ImportRequest, ImportResultSchema } from "@zynex/contracts";
import { apiSend } from "@/lib/api-client";

export function useImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ImportRequest) => apiSend("POST", "/api/v1/imports", request, ImportResultSchema),
    onSuccess: async (result) => {
      if (!result.applied) return;
      await Promise.all(
        ["users", "groups", "subjects", "courses"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
    },
  });
}
