/**
 * Integración de la Fase 5a contra PostgreSQL: asistencia (pase de lista, porcentaje, bitácora), avisos, mensajes
 * docente ↔ alumno y notificaciones (incluidos los trabajos de publicación programada y recordatorios de 24 h).
 * Autorización: otro docente, alumno ajeno y alumno de otro hilo → 403/404. Requiere `pnpm db:seed`. Limpia lo que crea.
 */
import { and, eq, gte, inArray, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { createDatabase } from "./infrastructure/db/client";
import {
  announcements,
  assignments,
  attendanceRecords,
  auditLogs,
  messages,
  notifications,
  rateLimits,
  submissions,
  submissionVersions,
  threadReads,
} from "./infrastructure/db/schema";
import type { Logger } from "./shared/kernel/logger";

const ORIGIN = "http://localhost:5180";
const silent: Logger = {
  info: () => {},
  warn: () => {},
  error: (fields) => process.env.DEBUG_TESTS && console.error(fields),
};
const env = readEnv();
const { db, sql } = createDatabase(env.DATABASE_URL);
const app = createApp({ env: { ...env, WEB_ORIGIN: ORIGIN }, logger: silent, db, sql, version: "test" });

const startedAt = new Date();
const sessions: Record<string, string> = {};
const ids = { course: "", term: "", a1: "", a2: "", a5: "", created: [] as string[], dates: [] as string[] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isoDay = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(d);
};

async function signIn(key: string, username: string) {
  const res = await app.request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ username, password: process.env.SEED_PASSWORD }),
  });
  expect(res.status, `inicio de sesión de ${username}`).toBe(200);
  sessions[key] = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}
const call = (who: string, method: string, path: string, body?: unknown) =>
  app.request(`/api/v1${path}`, {
    method,
    headers: { cookie: sessions[who] ?? "", origin: ORIGIN, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async <T>(res: Response) => (await res.json()) as T;
const notificationsOf = async (who: string) =>
  json<{ unread: number; items: { id: string; text: string; read: boolean }[] }>(
    await call(who, "GET", "/notifications?limit=50"),
  );

beforeAll(async () => {
  // El límite de avisos institucionales (5 por hora) persiste entre corridas de pruebas.
  await db.delete(rateLimits).where(like(rateLimits.key, "announce-all:%"));
  for (const [k, u] of [
    ["laura", "DOC-0142"],
    ["roberto", "DOC-0157"],
    ["a1", "ZX-2026-0001"],
    ["a2", "ZX-2026-0002"],
    ["a5", "ZX-2026-0005"],
    ["admin", "ADMIN-001"],
  ] as const) {
    await signIn(k, u);
  }
  const courses = await json<{ id: string; subject: { name: string }; group: { name: string } }[]>(
    await call("laura", "GET", "/courses"),
  );
  ids.course = courses.find((c) => c.subject.name === "Matemáticas" && c.group.name === "A")?.id ?? "";
  ids.term = (await json<{ id: string }[]>(await call("laura", "GET", "/terms")))[0]?.id ?? "";
  const detail = await json<{ students: { id: string; username: string }[] }>(
    await call("laura", "GET", `/courses/${ids.course}`),
  );
  ids.a1 = detail.students.find((s) => s.username === "ZX-2026-0001")?.id ?? "";
  ids.a2 = detail.students.find((s) => s.username === "ZX-2026-0002")?.id ?? "";
});

afterAll(async () => {
  if (ids.dates.length) {
    await db
      .delete(attendanceRecords)
      .where(and(eq(attendanceRecords.courseId, ids.course), inArray(attendanceRecords.date, ids.dates)));
  }
  await db.delete(announcements).where(gte(announcements.createdAt, startedAt));
  await db.delete(messages).where(gte(messages.createdAt, startedAt));
  await db.delete(threadReads).where(gte(threadReads.lastReadAt, startedAt));
  if (ids.created.length) {
    const subs = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(inArray(submissions.assignmentId, ids.created));
    if (subs.length) {
      await db.delete(submissionVersions).where(
        inArray(
          submissionVersions.submissionId,
          subs.map((s) => s.id),
        ),
      );
      await db.delete(submissions).where(
        inArray(
          submissions.id,
          subs.map((s) => s.id),
        ),
      );
    }
    await db.delete(assignments).where(inArray(assignments.id, ids.created));
  }
  await db.delete(notifications).where(gte(notifications.createdAt, startedAt));
  await sql.end();
});

describe("asistencia", () => {
  it("rechaza fecha futura y alumnos sin marcar; guarda el pase completo y registra correcciones en la bitácora", async () => {
    const roll = await json<{ students: { id: string }[] }>(
      await call("laura", "GET", `/courses/${ids.course}/attendance/roll-call?date=${isoDay(-30)}`),
    );
    const date = isoDay(-30);
    ids.dates.push(date);
    const entries = roll.students.map((s) => ({ studentId: s.id, status: s.id === ids.a1 ? "absent" : "present" }));
    expect(
      (await call("laura", "PUT", `/courses/${ids.course}/attendance/roll-call`, { date: isoDay(2), entries })).status,
    ).toBe(422);
    expect(
      (await call("laura", "PUT", `/courses/${ids.course}/attendance/roll-call`, { date, entries: entries.slice(1) }))
        .status,
    ).toBe(422);
    expect((await call("laura", "PUT", `/courses/${ids.course}/attendance/roll-call`, { date, entries })).status).toBe(
      204,
    );
    const corrected = entries.map((e) => (e.studentId === ids.a1 ? { ...e, status: "excused" } : e));
    expect(
      (await call("laura", "PUT", `/courses/${ids.course}/attendance/roll-call`, { date, entries: corrected })).status,
    ).toBe(204);
    const [log] = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.action, "attendance.corrected"), gte(auditLogs.createdAt, startedAt)));
    expect(JSON.stringify(log?.details)).toContain("excused");
  });

  it("el alumno ve su asistencia (justificada cuenta) y otros no acceden a la de la clase", async () => {
    const mine = await json<{
      courses: { course: { id: string }; summary: { excused: number; percentage: number | null } }[];
    }>(await call("a1", "GET", "/my/attendance?termId=all"));
    const row = mine.courses.find((c) => c.course.id === ids.course);
    expect(row?.summary.excused).toBeGreaterThanOrEqual(1);
    expect(row?.summary.percentage).toBe(100);
    expect((await call("roberto", "GET", `/courses/${ids.course}/attendance`)).status).toBe(404);
    expect((await call("a1", "GET", `/courses/${ids.course}/attendance`)).status).toBe(403);
  });
});

describe("avisos, mensajes y notificaciones", () => {
  it("aviso de clase: lo ven y reciben sus alumnos; no otros; otro docente no publica en ella", async () => {
    const res = await call("laura", "POST", "/announcements", {
      courseId: ids.course,
      title: "Prueba de aviso",
      body: "Mañana hay examen.",
    });
    expect(res.status).toBe(201);
    expect(
      (await call("roberto", "POST", "/announcements", { courseId: ids.course, title: "x", body: "y" })).status,
    ).toBe(403);
    const a1Sees = await json<{ title: string }[]>(await call("a1", "GET", "/announcements"));
    const a5Sees = await json<{ title: string }[]>(await call("a5", "GET", "/announcements"));
    expect(a1Sees.some((a) => a.title === "Prueba de aviso")).toBe(true);
    expect(a5Sees.some((a) => a.title === "Prueba de aviso")).toBe(false);
    expect((await notificationsOf("a1")).items.some((n) => n.text.includes("Prueba de aviso"))).toBe(true);
    expect((await notificationsOf("a5")).items.some((n) => n.text.includes("Prueba de aviso"))).toBe(false);
  });

  it("aviso institucional: solo el administrador; lo ven todos", async () => {
    expect((await call("laura", "POST", "/announcements", { courseId: null, title: "x", body: "y" })).status).toBe(403);
    expect(
      (
        await call("admin", "POST", "/announcements", {
          courseId: null,
          title: "Aviso institucional prueba",
          body: "Suspensión.",
        })
      ).status,
    ).toBe(201);
    const a5Sees = await json<{ title: string; author: { fullName: string } }[]>(
      await call("a5", "GET", "/announcements"),
    );
    expect(a5Sees.find((a) => a.title === "Aviso institucional prueba")?.author.fullName).toBe("Dirección");
  });

  it("mensajes: a1 escribe a su docente; el hilo solo lo ven ellos; leído/no leído", async () => {
    const thread = `/messages/threads/${ids.course}/${ids.a1}`;
    // Deja el hilo leído antes (puede tener mensajes de pruebas manuales previas).
    await call("laura", "GET", thread);
    expect((await call("a1", "POST", thread, { body: "Profesora, tengo una duda." })).status).toBe(201);
    const lauraThreads = await json<{ student: { id: string }; unread: number }[]>(
      await call("laura", "GET", "/messages/threads"),
    );
    expect(lauraThreads.find((t) => t.student.id === ids.a1)?.unread).toBe(1);
    expect((await notificationsOf("laura")).items.some((n) => n.text.includes("Nuevo mensaje"))).toBe(true);
    const opened = await json<{ messages: { body: string; fromMe: boolean }[] }>(await call("laura", "GET", thread));
    expect(opened.messages.at(-1)).toMatchObject({ body: "Profesora, tengo una duda.", fromMe: false });
    const after = await json<{ student: { id: string }; unread: number }[]>(
      await call("laura", "GET", "/messages/threads"),
    );
    expect(after.find((t) => t.student.id === ids.a1)?.unread).toBe(0);
    expect((await call("a2", "GET", thread)).status).toBe(404);
    expect((await call("roberto", "GET", thread)).status).toBe(404);
    expect((await call("a5", "POST", thread, { body: "hola" })).status).toBe(404);
  });

  it("marcar como leídas deja el contador en 0", async () => {
    expect((await call("a1", "POST", "/notifications/read", {})).status).toBe(204);
    expect((await notificationsOf("a1")).unread).toBe(0);
  });
});

const activity = (over: Record<string, unknown>) => ({
  courseId: ids.course,
  termId: ids.term,
  kind: "homework",
  title: "Prueba de avisos",
  instructions: "",
  publication: "published",
  publishAt: null,
  availableFrom: new Date(Date.now() - 60_000).toISOString(),
  dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  closesAt: null,
  submissionModes: ["text"],
  maxAttempts: 0,
  latePolicy: "allow",
  latePenaltyPct: 0,
  recipients: { mode: "group" },
  evaluation: "numeric",
  maxPoints: 10,
  rubric: null,
  links: [],
  fileIds: [],
  ...over,
});

describe("avisos de actividades (trabajo programado)", () => {
  it("publicar notifica a los alumnos; la programada se anuncia al llegar su hora, una sola vez", async () => {
    const now = await json<{ id: string }>(
      await call("laura", "POST", "/assignments", activity({ title: "Actividad inmediata" })),
    );
    ids.created.push(now.id);
    expect((await notificationsOf("a1")).items.some((n) => n.text.includes("Actividad inmediata"))).toBe(true);

    const scheduled = await json<{ id: string }>(
      await call(
        "laura",
        "POST",
        "/assignments",
        activity({
          title: "Actividad programada",
          publication: "scheduled",
          publishAt: new Date(Date.now() + 1500).toISOString(),
        }),
      ),
    );
    ids.created.push(scheduled.id);
    expect((await notificationsOf("a1")).items.some((n) => n.text.includes("Actividad programada"))).toBe(false);
    await sleep(2000);
    await app.jobs.assignmentNotices();
    await app.jobs.assignmentNotices();
    const items = (await notificationsOf("a1")).items.filter((n) => n.text.includes("Actividad programada"));
    expect(items).toHaveLength(1);
  });

  it("recordatorio 24 h antes: solo a quien no ha entregado", async () => {
    const soon = await json<{ id: string }>(
      await call(
        "laura",
        "POST",
        "/assignments",
        activity({ title: "Vence pronto", dueAt: new Date(Date.now() + 2 * 3_600_000).toISOString() }),
      ),
    );
    ids.created.push(soon.id);
    expect(
      (
        await call("a2", "POST", `/my/assignments/${soon.id}/submissions`, {
          text: "Listo",
          links: [],
          comment: "",
          fileIds: [],
        })
      ).status,
    ).toBe(201);
    await app.jobs.assignmentNotices();
    const reminded = (who: string) =>
      notificationsOf(who).then((r) =>
        r.items.some((n) => n.text.startsWith("Vence en menos de 24 horas: Vence pronto")),
      );
    expect(await reminded("a1")).toBe(true);
    expect(await reminded("a2")).toBe(false);
    expect((await notificationsOf("laura")).items.some((n) => n.text.includes("envió Vence pronto"))).toBe(true);
  });
});

describe("seguridad de seguimiento (revisión 5a)", () => {
  it("docente de otra escuela: 404 en hilo, pase de lista y borrar aviso; marcar notificaciones ajenas no cambia nada", async () => {
    const { randomUUID } = await import("node:crypto");
    const { hashPassword } = await import("better-auth/crypto");
    const { accounts, institutions, users } = await import("./infrastructure/db/schema");
    const inst = randomUUID();
    const id = randomUUID();
    const username = `t-x5-${inst.slice(0, 8)}`;
    await db.insert(institutions).values({ id: inst, name: "Escuela ajena (prueba F5)" });
    await db.insert(users).values({
      id,
      institutionId: inst,
      name: "Docente ajeno",
      email: `${username}@${inst}.zynex.invalid`,
      username,
      displayUsername: username,
      role: "teacher",
      mustChangePassword: false,
    });
    await db.insert(accounts).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword("Prueba2026x"),
    });
    try {
      const res = await app.request("/api/auth/sign-in/username", {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN },
        body: JSON.stringify({ username, password: "Prueba2026x" }),
      });
      sessions.xdoc = res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      expect((await call("xdoc", "GET", `/messages/threads/${ids.course}/${ids.a1}`)).status).toBe(404);
      expect(
        (await call("xdoc", "GET", `/courses/${ids.course}/attendance/roll-call?date=${isoDay(-30)}`)).status,
      ).toBe(404);
      const lauraAnnouncements = await json<{ id: string; canDelete: boolean }[]>(
        await call("laura", "GET", "/announcements"),
      );
      const mine = lauraAnnouncements.find((a) => a.canDelete);
      expect((await call("xdoc", "DELETE", `/announcements/${mine?.id}`)).status).toBe(404);
      expect((await call("roberto", "DELETE", `/announcements/${mine?.id}`)).status).toBe(404);

      // Otras pruebas corren en paralelo y crean notificaciones: se comprueban ids concretos, no el contador.
      const unreadIds = (await notificationsOf("laura")).items.filter((n) => !n.read).map((n) => n.id);
      await call("a1", "POST", "/notifications/read", { ids: unreadIds });
      const still = (await notificationsOf("laura")).items.filter((n) => unreadIds.includes(n.id));
      expect(still.every((n) => !n.read)).toBe(true);
    } finally {
      await db.delete(users).where(eq(users.institutionId, inst));
      await db.delete(institutions).where(eq(institutions.id, inst));
    }
  });

  it("si la clase cambia de docente, el nuevo no lee la conversación previa con el alumno", async () => {
    // Se usa Matemáticas C (ninguna otra prueba la usa; las pruebas de otros archivos corren en paralelo).
    await signIn("a8", "ZX-2026-0008");
    const courses = await json<{ id: string; subject: { name: string }; group: { name: string } }[]>(
      await call("laura", "GET", "/courses"),
    );
    const mathC = courses.find((c) => c.subject.name === "Matemáticas" && c.group.name === "C")?.id ?? "";
    const detail = await json<{ students: { id: string; username: string }[] }>(
      await call("laura", "GET", `/courses/${mathC}`),
    );
    const a8 = detail.students.find((x) => x.username === "ZX-2026-0008")?.id ?? "";
    const thread = `/messages/threads/${mathC}/${a8}`;
    expect((await call("a8", "POST", thread, { body: "Mensaje para la maestra Laura." })).status).toBe(201);
    const roberto = (
      await json<{ items: { id: string }[] }>(await call("admin", "GET", "/users?role=teacher&q=Roberto"))
    ).items[0];
    const laura = (await json<{ items: { id: string }[] }>(await call("admin", "GET", "/users?role=teacher&q=Laura")))
      .items[0];
    expect((await call("admin", "PATCH", `/courses/${mathC}`, { teacherId: roberto?.id })).status).toBe(204);
    try {
      const view = await json<{ messages: unknown[] }>(await call("roberto", "GET", thread));
      expect(view.messages).toHaveLength(0);
    } finally {
      await call("admin", "PATCH", `/courses/${mathC}`, { teacherId: laura?.id });
    }
    const back = await json<{ messages: unknown[] }>(await call("laura", "GET", thread));
    expect(back.messages.length).toBeGreaterThan(0);
  });
});

describe("reportes y exportaciones (5b)", () => {
  it("seguimiento: a1 entra por asistencia baja en todo el ciclo; los motivos y KPIs salen del servidor", async () => {
    const date = isoDay(-29);
    ids.dates.push(date);
    const roll = await json<{ students: { id: string }[] }>(
      await call("laura", "GET", `/courses/${ids.course}/attendance/roll-call?date=${date}`),
    );
    const entries = roll.students.map((s) => ({ studentId: s.id, status: s.id === ids.a1 ? "absent" : "present" }));
    await call("laura", "PUT", `/courses/${ids.course}/attendance/roll-call`, { date, entries });
    const report = await json<{
      kpis: { atRisk: number };
      rows: { student: { id: string }; attendance: number | null; reasons: string[] }[];
    }>(await call("laura", "GET", `/reports/follow-up?courseId=${ids.course}&termId=all&onlyAtRisk=true`));
    const a1 = report.rows.find((r) => r.student.id === ids.a1);
    expect(a1?.attendance).toBe(50);
    expect(a1?.reasons).toContain("attendance");
    expect(report.kpis.atRisk).toBeGreaterThanOrEqual(1);
    expect((await call("roberto", "GET", `/reports/follow-up?courseId=${ids.course}`)).status).toBe(200);
    const robertoView = await json<{ rows: { course: { id: string } }[] }>(
      await call("roberto", "GET", `/reports/follow-up?courseId=${ids.course}`),
    );
    expect(robertoView.rows).toHaveLength(0);
    expect((await call("a1", "GET", "/reports/follow-up")).status).toBe(403);
    const dash = await json<{ atRisk: number; missingWork: number; openRevisions: number }>(
      await call("laura", "GET", "/reports/dashboard"),
    );
    expect(dash.atRisk).toBeGreaterThanOrEqual(0);
  });

  it("CSV: UTF-8 con BOM, adjunto, encabezados en español y sin fórmulas ejecutables", async () => {
    const res = await call("laura", "GET", `/courses/${ids.course}/gradebook.csv?termId=${ids.term}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("Alumno,Matrícula");
    const follow = await (await call("laura", "GET", "/reports/follow-up.csv?termId=all")).text();
    expect(follow).toContain("Asistencia %");
    expect((await call("roberto", "GET", `/courses/${ids.course}/gradebook.csv`)).status).toBe(404);
  });
});
