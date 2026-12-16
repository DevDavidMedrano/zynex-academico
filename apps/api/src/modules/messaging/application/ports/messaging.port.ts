import type { Actor } from "../../../../shared/kernel/actor";

export interface AnnouncementRecord {
  id: string;
  institutionId: string;
  courseId: string | null;
  authorId: string;
  title: string;
  body: string;
  createdAt: Date;
}

export interface MessageRecord {
  id: string;
  institutionId: string;
  courseId: string;
  studentId: string;
  senderId: string;
  teacherId: string;
  body: string;
  createdAt: Date;
}

export interface MessagingRepository {
  listAnnouncements(
    institutionId: string,
    filter: { courseIds: readonly string[]; includeInstitutional: boolean },
  ): Promise<AnnouncementRecord[]>;
  findAnnouncement(institutionId: string, id: string): Promise<AnnouncementRecord | null>;
  insertAnnouncement(a: AnnouncementRecord): Promise<void>;
  deleteAnnouncement(institutionId: string, id: string): Promise<void>;
  /** Mensajes de varios hilos (para listar hilos) o de uno. */
  /** Solo los mensajes con el docente actual de cada clase (privacidad si la clase cambia de docente). */
  listMessages(
    institutionId: string,
    filter: { courses: readonly { id: string; teacherId: string }[]; studentId?: string },
  ): Promise<MessageRecord[]>;
  insertMessage(m: MessageRecord): Promise<void>;
  lastReads(institutionId: string, userId: string): Promise<Map<string, Date>>;
  markThreadRead(institutionId: string, courseId: string, studentId: string, userId: string, at: Date): Promise<void>;
}

export interface NotificationRecord {
  id: string;
  text: string;
  link: string | null;
  createdAt: Date;
  readAt: Date | null;
}

export interface NotificationRepository {
  list(institutionId: string, userId: string, limit: number): Promise<{ items: NotificationRecord[]; unread: number }>;
  markRead(institutionId: string, userId: string, ids: readonly string[] | null, at: Date): Promise<void>;
  markReadByLink(institutionId: string, userId: string, link: string, at: Date): Promise<void>;
}

export interface MessagingCourse {
  id: string;
  teacherId: string;
  subject: string;
  group: string;
}

export interface MessagingCollaborators {
  courses(
    institutionId: string,
    filter: { teacherId?: string; studentId?: string; courseIds?: readonly string[] },
  ): Promise<MessagingCourse[]>;
  enrolledStudentIds(institutionId: string, courseId: string): Promise<string[]>;
  isEnrolled(institutionId: string, courseId: string, studentId: string): Promise<boolean>;
  names(institutionId: string, ids: readonly string[]): Promise<Map<string, { fullName: string; username: string }>>;
  /** Usuarios activos de la escuela (para avisos institucionales). */
  activeUserIds(actor: Actor, roles: readonly ("student" | "teacher")[]): Promise<string[]>;
}
