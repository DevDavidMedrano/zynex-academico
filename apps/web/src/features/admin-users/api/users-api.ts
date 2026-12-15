import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CreatedUserSchema,
  type CreateUserBody,
  CredentialSchema,
  type Role,
  type UpdateUserBody,
  UserListSchema,
  UserSchema,
} from "@zynex/contracts";
import { apiGet, apiSend } from "@/lib/api-client";

export interface UserFilters {
  role?: Role;
  status?: "active" | "inactive";
  q?: string;
  page?: number;
  pageSize?: number;
}

export const usersKeys = {
  all: ["users"] as const,
  list: (filters: UserFilters) => [...usersKeys.all, "list", filters] as const,
};

function toQuery(filters: UserFilters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function useUsers(filters: UserFilters, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: usersKeys.list(filters),
    queryFn: ({ signal }) => apiGet(`/api/v1/users${toQuery(filters)}`, UserListSchema, { signal }),
    placeholderData: keepPreviousData,
    enabled: options.enabled,
  });
}

export function useUserMutations() {
  const queryClient = useQueryClient();
  // Los cambios de usuarios afectan listas de usuarios y de clases (nombre del docente o del alumno).
  const onSuccess = async () => {
    await queryClient.invalidateQueries({ queryKey: usersKeys.all });
    await queryClient.invalidateQueries({ queryKey: ["courses"] });
  };
  return {
    create: useMutation({
      mutationFn: (body: CreateUserBody) => apiSend("POST", "/api/v1/users", body, CreatedUserSchema),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: string; body: UpdateUserBody }) =>
        apiSend("PATCH", `/api/v1/users/${id}`, body, UserSchema),
      onSuccess,
    }),
    resetPassword: useMutation({
      mutationFn: (id: string) => apiSend("POST", `/api/v1/users/${id}/reset-password`, {}, CredentialSchema),
      onSuccess,
    }),
  };
}
