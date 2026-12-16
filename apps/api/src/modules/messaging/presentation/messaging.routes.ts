import { createRoute, z } from "@hono/zod-openapi";
import {
  AnnouncementBodySchema,
  AnnouncementSchema,
  MarkReadBodySchema,
  MessageBodySchema,
  NotificationsQuerySchema,
  NotificationsSchema,
  ThreadParamsSchema,
  ThreadSchema,
  ThreadSummarySchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { DeleteAnnouncementUseCase } from "../application/delete-announcement.use-case";
import type { GetThreadUseCase } from "../application/get-thread.use-case";
import type { ListAnnouncementsUseCase } from "../application/list-announcements.use-case";
import type { ListNotificationsUseCase } from "../application/list-notifications.use-case";
import type { ListThreadsUseCase } from "../application/list-threads.use-case";
import type { MarkNotificationsReadUseCase } from "../application/mark-notifications-read.use-case";
import type { PublishAnnouncementUseCase } from "../application/publish-announcement.use-case";
import type { SendMessageUseCase } from "../application/send-message.use-case";

interface Deps {
  guards: AuthGuards;
  listAnnouncements: ListAnnouncementsUseCase;
  publish: PublishAnnouncementUseCase;
  remove: DeleteAnnouncementUseCase;
  threads: ListThreadsUseCase;
  thread: GetThreadUseCase;
  send: SendMessageUseCase;
  notifications: ListNotificationsUseCase;
  markRead: MarkNotificationsReadUseCase;
}

export function createMessagingRoutes(d: Deps) {
  const anyUser = d.guards.authenticate();
  const teacherOrAdmin = d.guards.requireRoles("teacher", "institution_admin");
  const teacherOrStudent = d.guards.requireRoles("teacher", "student");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/announcements",
        tags: ["Avisos"],
        middleware: [anyUser] as const,
        responses: { 200: jsonResponse(z.array(AnnouncementSchema), "Avisos") },
      }),
      async (c) => c.json(await d.listAnnouncements.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/announcements",
        tags: ["Avisos"],
        summary: "Publicar aviso (docente: su clase; administrador: institucional)",
        middleware: [teacherOrAdmin] as const,
        request: { body: jsonBody(AnnouncementBodySchema) },
        responses: { 201: jsonResponse(z.object({ id: z.string() }), "Aviso publicado") },
      }),
      async (c) => c.json(await d.publish.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "delete",
        path: "/announcements/{id}",
        tags: ["Avisos"],
        middleware: [teacherOrAdmin] as const,
        request: { params: IdParams },
        responses: { 204: { description: "Aviso borrado" } },
      }),
      async (c) => {
        await d.remove.execute(c.get("actor"), c.req.valid("param").id);
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/messages/threads",
        tags: ["Mensajes"],
        middleware: [teacherOrStudent] as const,
        responses: { 200: jsonResponse(z.array(ThreadSummarySchema), "Conversaciones") },
      }),
      async (c) => c.json(await d.threads.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/messages/threads/{courseId}/{studentId}",
        tags: ["Mensajes"],
        middleware: [teacherOrStudent] as const,
        request: { params: ThreadParamsSchema },
        responses: { 200: jsonResponse(ThreadSchema, "Conversación") },
      }),
      async (c) => {
        const { courseId, studentId } = c.req.valid("param");
        return c.json(await d.thread.execute(c.get("actor"), courseId, studentId), 200);
      },
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/messages/threads/{courseId}/{studentId}",
        tags: ["Mensajes"],
        middleware: [teacherOrStudent] as const,
        request: { params: ThreadParamsSchema, body: jsonBody(MessageBodySchema) },
        responses: { 201: jsonResponse(z.object({ id: z.string() }), "Mensaje enviado") },
      }),
      async (c) => {
        const { courseId, studentId } = c.req.valid("param");
        return c.json(await d.send.execute(c.get("actor"), courseId, studentId, c.req.valid("json").body), 201);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/notifications",
        tags: ["Notificaciones"],
        middleware: [anyUser] as const,
        request: { query: NotificationsQuerySchema },
        responses: { 200: jsonResponse(NotificationsSchema, "Notificaciones") },
      }),
      async (c) => c.json(await d.notifications.execute(c.get("actor"), c.req.valid("query").limit), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/notifications/read",
        tags: ["Notificaciones"],
        middleware: [anyUser] as const,
        request: { body: jsonBody(MarkReadBodySchema) },
        responses: { 204: { description: "Marcadas" } },
      }),
      async (c) => {
        await d.markRead.execute(c.get("actor"), c.req.valid("json").ids);
        return c.body(null, 204);
      },
    );
}
