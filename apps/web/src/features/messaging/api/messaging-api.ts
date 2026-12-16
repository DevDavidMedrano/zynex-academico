import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnnouncementSchema, NotificationsSchema, ThreadSchema, ThreadSummarySchema } from "@zynex/contracts";
import { z } from "zod";
import { apiGet, apiSend } from "@/lib/api-client";

export const messagingKeys = {
  announcements: ["announcements"] as const,
  threads: ["messages", "threads"] as const,
  thread: (courseId: string, studentId: string) => ["messages", "thread", courseId, studentId] as const,
  notifications: ["notifications"] as const,
};

const NOTIFICATIONS_LIMIT = 20;

// ---------- Avisos ----------

export function useAnnouncements() {
  return useQuery({
    queryKey: messagingKeys.announcements,
    queryFn: ({ signal }) => apiGet("/api/v1/announcements", z.array(AnnouncementSchema), { signal }),
  });
}

export function useAnnouncementMutations() {
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: messagingKeys.announcements });
  return {
    create: useMutation({
      mutationFn: (body: { courseId: string | null; title: string; body: string }) =>
        apiSend("POST", "/api/v1/announcements", body),
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: (id: string) => apiSend("DELETE", `/api/v1/announcements/${id}`),
      onSuccess,
    }),
  };
}

// ---------- Mensajes ----------

export function useThreads() {
  return useQuery({
    queryKey: messagingKeys.threads,
    queryFn: ({ signal }) => apiGet("/api/v1/messages/threads", z.array(ThreadSummarySchema), { signal }),
  });
}

const threadPath = (courseId: string, studentId: string) =>
  `/api/v1/messages/threads/${encodeURIComponent(courseId)}/${encodeURIComponent(studentId)}`;

/** Al abrir un hilo el servidor marca sus mensajes como leídos; se refresca cada 30 s mientras está abierto. */
export function useThread(courseId: string, studentId: string) {
  return useQuery({
    queryKey: messagingKeys.thread(courseId, studentId),
    queryFn: ({ signal }) => apiGet(threadPath(courseId, studentId), ThreadSchema, { signal }),
    refetchInterval: 30_000,
  });
}

export function useSendMessage(courseId: string, studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { body: string }) => apiSend("POST", threadPath(courseId, studentId), body),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: messagingKeys.thread(courseId, studentId) }),
        queryClient.invalidateQueries({ queryKey: messagingKeys.threads }),
      ]);
    },
  });
}

// ---------- Notificaciones ----------

/** Contador de la campana: cada 60 s y al volver a la ventana. */
export function useNotifications() {
  return useQuery({
    queryKey: messagingKeys.notifications,
    queryFn: ({ signal }) =>
      apiGet(`/api/v1/notifications?limit=${NOTIFICATIONS_LIMIT}`, NotificationsSchema, { signal }),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
}

/** Sin `ids` marca todas como leídas. */
export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => apiSend("POST", "/api/v1/notifications/read", ids ? { ids } : {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: messagingKeys.notifications }),
  });
}
