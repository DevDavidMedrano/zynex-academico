import { z } from "zod";

const CourseRef = z.object({ id: z.string(), subject: z.string(), group: z.string() });

export const AnnouncementSchema = z.object({
  id: z.string(),
  /** null = aviso institucional (dirección). */
  course: CourseRef.nullable(),
  author: z.object({ fullName: z.string() }),
  title: z.string(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  canDelete: z.boolean(),
});
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const AnnouncementBodySchema = z.object({
  /** Docente: una de sus clases. Administrador: null (institucional). */
  courseId: z.uuid().nullable(),
  title: z.string().trim().min(1, "Escribe el título.").max(160),
  body: z.string().trim().min(1, "Escribe el mensaje.").max(5000),
});

export const ThreadSummarySchema = z.object({
  course: CourseRef,
  student: z.object({ id: z.string(), fullName: z.string(), username: z.string() }),
  teacher: z.object({ fullName: z.string() }),
  lastMessage: z.object({ body: z.string(), createdAt: z.iso.datetime(), fromMe: z.boolean() }).nullable(),
  unread: z.number().int(),
});
export type ThreadSummary = z.infer<typeof ThreadSummarySchema>;

export const ThreadSchema = ThreadSummarySchema.omit({ lastMessage: true, unread: true }).extend({
  messages: z.array(
    z.object({
      id: z.string(),
      body: z.string(),
      createdAt: z.iso.datetime(),
      fromMe: z.boolean(),
      senderName: z.string(),
    }),
  ),
});
export type Thread = z.infer<typeof ThreadSchema>;

export const ThreadParamsSchema = z.object({ courseId: z.uuid(), studentId: z.string().min(1).max(60) });
export const MessageBodySchema = z.object({ body: z.string().trim().min(1, "Escribe un mensaje.").max(2000) });

export const NotificationSchema = z.object({
  id: z.string(),
  text: z.string(),
  link: z.string().nullable(),
  createdAt: z.iso.datetime(),
  read: z.boolean(),
});
export const NotificationsSchema = z.object({ unread: z.number().int(), items: z.array(NotificationSchema) });
export type Notifications = z.infer<typeof NotificationsSchema>;
export const NotificationsQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });
/** Sin `ids` marca todas como leídas. */
export const MarkReadBodySchema = z.object({ ids: z.array(z.uuid()).max(100).optional() });
