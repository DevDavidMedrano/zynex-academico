/**
 * Prueba de integración de autorización (AGENTS.md §10 y §14.3): un usuario de otro grupo u otra institución
 * recibe 403/404 en cada módulo. Usa la base de desarrollo con el seed (`pnpm db:seed`) y crea una escuela ajena
 * temporal que se borra al terminar.
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { createDatabase } from "./infrastructure/db/client";
import { accounts, attemptThrottles, courses, groups, institutions, subjects, users } from "./infrastructure/db/schema";
import type { Logger } from "./shared/kernel/logger";

const PASSWORD = "Prueba2026x";
const ORIGIN = "http://localhost:5180";
const silent: Logger = { info: () => {}, warn: () => {}, error: () => {} };

const env = readEnv();
const { db, sql } = createDatabase(env.DATABASE_URL);
const app = createApp({ env: { ...env, WEB_ORIGIN: ORIGIN }, logger: silent, db, sql, version: "test" });

const other = { institutionId: randomUUID(), adminId: randomUUID(), teacherId: randomUUID(), courseId: "" };
const suffix = other.institutionId.slice(0, 8);
const otherAdmin = `t-admin-${suffix}`;
const otherTeacher = `t-doc-${suffix}`;
const demo = { institutionId: "", courseMatA: "", courseEspA: "", lauraId: "" };

async function signIn(username: string, password: string): Promise<string> {
  const res = await app.request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ username, password }),
  });
  expect(res.status, `inicio de sesión de ${username}`).toBe(200);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const call = (cookie: string, method: string, path: string, body?: unknown) =>
  app.request(`/api/v1${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const sessions: Record<string, string> = {};

beforeAll(async () => {
  const seedPassword = process.env.SEED_PASSWORD ?? "";
  const [laura] = await db.select().from(users).where(eq(users.username, "doc-0142"));
  if (!laura) throw new Error("Falta el seed de desarrollo: ejecuta `pnpm db:seed`.");
  demo.institutionId = laura.institutionId;
  demo.lauraId = laura.id;
  const demoCourses = await db
    .select({ id: courses.id, subject: subjects.name, group: groups.name })
    .from(courses)
    .innerJoin(subjects, eq(subjects.id, courses.subjectId))
    .innerJoin(groups, eq(groups.id, courses.groupId))
    .where(eq(courses.institutionId, demo.institutionId));
  demo.courseMatA = demoCourses.find((c) => c.subject === "Matemáticas" && c.group === "A")?.id ?? "";
  demo.courseEspA = demoCourses.find((c) => c.subject === "Español" && c.group === "A")?.id ?? "";

  // Escuela ajena con su admin, su docente y una clase.
  const hash = await hashPassword(PASSWORD);
  await db.insert(institutions).values({ id: other.institutionId, name: "Escuela ajena (prueba)" });
  for (const [id, username, role] of [
    [other.adminId, otherAdmin, "institution_admin"],
    [other.teacherId, otherTeacher, "teacher"],
  ] as const) {
    await db.insert(users).values({
      id,
      institutionId: other.institutionId,
      name: `Usuario ${username}`,
      email: `${username}@${other.institutionId}.zynex.invalid`,
      username,
      displayUsername: username,
      role,
      mustChangePassword: false,
    });
    await db
      .insert(accounts)
      .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
  }
  const [g] = await db.insert(groups).values({ institutionId: other.institutionId, name: "Z" }).returning();
  const [s] = await db.insert(subjects).values({ institutionId: other.institutionId, name: "Química" }).returning();
  if (!g || !s) throw new Error("No se pudo preparar la escuela ajena.");
  const [c] = await db
    .insert(courses)
    .values({ institutionId: other.institutionId, subjectId: s.id, groupId: g.id, teacherId: other.teacherId })
    .returning();
  other.courseId = c?.id ?? "";

  sessions.otherAdmin = await signIn(otherAdmin, PASSWORD);
  sessions.otherTeacher = await signIn(otherTeacher, PASSWORD);
  sessions.laura = await signIn("DOC-0142", seedPassword);
  sessions.a5 = await signIn("ZX-2026-0005", seedPassword);
  sessions.demoAdmin = await signIn("ADMIN-001", seedPassword);
});

afterAll(async () => {
  await db.delete(courses).where(eq(courses.institutionId, other.institutionId));
  await db.delete(users).where(eq(users.institutionId, other.institutionId));
  await db.delete(attemptThrottles).where(like(attemptThrottles.key, `%${suffix}%`));
  await db.delete(institutions).where(eq(institutions.id, other.institutionId));
  await sql.end();
});

describe("identity: usuarios", () => {
  it("un docente no administra usuarios (403)", async () => {
    expect((await call(sessions.laura ?? "", "GET", "/users")).status).toBe(403);
  });

  it("el admin de otra escuela no ve ni modifica usuarios ajenos (404)", async () => {
    const list = (await (await call(sessions.otherAdmin ?? "", "GET", "/users")).json()) as { items: { id: string }[] };
    expect(list.items.some((u) => u.id === demo.lauraId)).toBe(false);
    expect((await call(sessions.otherAdmin ?? "", "PATCH", `/users/${demo.lauraId}`, { active: false })).status).toBe(
      404,
    );
    expect((await call(sessions.otherAdmin ?? "", "POST", `/users/${demo.lauraId}/reset-password`)).status).toBe(404);
  });
});

describe("institutions: configuración", () => {
  it("un docente no cambia la configuración (403)", async () => {
    expect((await call(sessions.laura ?? "", "PATCH", "/institution", { gradeScale: 100 })).status).toBe(403);
  });

  it("el admin de otra escuela solo cambia la suya", async () => {
    const res = await call(sessions.otherAdmin ?? "", "PATCH", "/institution", { name: "Escuela ajena editada" });
    expect(((await res.json()) as { id: string }).id).toBe(other.institutionId);
    const [demoInst] = await db.select().from(institutions).where(eq(institutions.id, demo.institutionId));
    expect(demoInst?.name).toBe("Colegio Demo Zynex");
  });
});

describe("academic: clases", () => {
  it("un docente no ve la clase de otro docente ni la de otra escuela (404)", async () => {
    expect((await call(sessions.laura ?? "", "GET", `/courses/${demo.courseEspA}`)).status).toBe(404);
    expect((await call(sessions.laura ?? "", "GET", `/courses/${other.courseId}`)).status).toBe(404);
  });

  it("un alumno no ve una clase en la que no está inscrito (404)", async () => {
    expect((await call(sessions.a5 ?? "", "GET", `/courses/${demo.courseMatA}`)).status).toBe(404);
  });

  it("el admin de otra escuela no ve ni modifica clases ajenas (404)", async () => {
    const list = (await (await call(sessions.otherAdmin ?? "", "GET", "/courses")).json()) as { id: string }[];
    expect(list.map((c) => c.id)).toEqual([other.courseId]);
    expect((await call(sessions.otherAdmin ?? "", "GET", `/courses/${demo.courseMatA}`)).status).toBe(404);
    expect((await call(sessions.otherAdmin ?? "", "DELETE", `/courses/${demo.courseMatA}`)).status).toBe(404);
  });

  it("el admin no asigna como docente a alguien de otra escuela (422)", async () => {
    const res = await call(sessions.demoAdmin ?? "", "PATCH", `/courses/${demo.courseMatA}`, {
      teacherId: other.teacherId,
    });
    expect(res.status).toBe(422);
  });
});

const signInRaw = (username: string, password: string, headers: Record<string, string> = {}) =>
  app.request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify({ username, password }),
  });

describe("seguridad del acceso", () => {
  it("bloquea una matrícula tras 5 fallos aunque cambie X-Forwarded-For (429)", async () => {
    const target = `t-nadie-${suffix}`;
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await signInRaw(target, "Incorrecta1", { "x-forwarded-for": `10.0.0.${i}` })).status);
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });

  it("rechaza mutaciones desde otro origen (403) e ids que no son UUID (422)", async () => {
    const foreign = await app.request("/api/v1/terms", {
      method: "POST",
      headers: { cookie: sessions.demoAdmin ?? "", origin: "https://evil.test", "content-type": "application/json" },
      body: JSON.stringify({ name: "X", startsOn: null, endsOn: null }),
    });
    expect(foreign.status).toBe(403);
    expect((await call(sessions.laura ?? "", "GET", "/courses/abc")).status).toBe(422);
  });

  it("con contraseña temporal solo se puede cambiar la contraseña; al cambiarla se cierran las demás sesiones", async () => {
    const created = await call(sessions.otherAdmin ?? "", "POST", "/users", {
      username: `t-alu-${suffix}`,
      fullName: "Alumno Temporal",
      role: "student",
    });
    expect(created.status).toBe(201);
    const { credential } = (await created.json()) as { credential: { username: string; temporaryPassword: string } };
    const first = await signIn(credential.username, credential.temporaryPassword);
    const second = await signIn(credential.username, credential.temporaryPassword);
    const blocked = await call(first, "GET", "/courses");
    expect(blocked.status).toBe(403);
    expect(((await blocked.json()) as { error: { code: string } }).error.code).toBe("PASSWORD_CHANGE_REQUIRED");

    const changed = await call(first, "POST", "/me/password", {
      currentPassword: credential.temporaryPassword,
      newPassword: "NuevaClave2026",
    });
    expect(changed.status).toBe(204);
    expect((await call(first, "GET", "/courses")).status).toBe(200);
    expect((await call(second, "GET", "/me")).status).toBe(401);
  });
});
