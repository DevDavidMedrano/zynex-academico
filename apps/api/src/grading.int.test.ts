/**
 * Integración de la Fase 3 (calificación) contra PostgreSQL: flujo crítico 2 de AGENTS §14.5 (calificar con rúbrica,
 * borrador, publicar en lote, el alumno ve la nota) y autorización (otro docente, alumno, otra escuela → 403/404).
 * Requiere `pnpm infra:up` y `pnpm db:seed`. Limpia lo que crea.
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { createDatabase } from "./infrastructure/db/client";
import {
  accounts,
  assignments,
  courseWeightings,
  grades,
  institutions,
  rubricTemplates,
  submissions,
  submissionVersions,
  users,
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

const sessions: Record<string, string> = {};
const ids = { assignment: "", course: "", term: "", a1: "", a2: "", a3: "", outsiderInstitution: "" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function signIn(key: string, username: string, password = process.env.SEED_PASSWORD ?? "") {
  const res = await app.request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ username, password }),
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

const activityBody = (over: Record<string, unknown> = {}) => ({
  courseId: ids.course,
  termId: ids.term,
  kind: "project",
  title: "Prueba de calificación",
  instructions: "",
  publication: "published",
  publishAt: null,
  availableFrom: new Date(Date.now() - 60_000).toISOString(),
  dueAt: new Date(Date.now() + 3000).toISOString(),
  closesAt: null,
  submissionModes: ["text"],
  maxAttempts: 0,
  latePolicy: "penalize",
  latePenaltyPct: 10,
  recipients: { mode: "group" },
  evaluation: "rubric",
  maxPoints: 10,
  rubric: [
    { name: "Contenido", description: "", max: 6 },
    { name: "Presentación", description: "", max: 4 },
  ],
  links: [],
  fileIds: [],
  ...over,
});

beforeAll(async () => {
  await signIn("laura", "DOC-0142");
  await signIn("roberto", "DOC-0157");
  await signIn("a1", "ZX-2026-0001");
  await signIn("a3", "ZX-2026-0003");
  await signIn("a5", "ZX-2026-0005");
  await signIn("a2", "ZX-2026-0002");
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
  ids.a3 = detail.students.find((s) => s.username === "ZX-2026-0003")?.id ?? "";

  // Docente de otra escuela.
  ids.outsiderInstitution = randomUUID();
  await db.insert(institutions).values({ id: ids.outsiderInstitution, name: "Escuela ajena (prueba F3)" });
  const id = randomUUID();
  const username = `t-xdoc3-${ids.outsiderInstitution.slice(0, 8)}`;
  await db.insert(users).values({
    id,
    institutionId: ids.outsiderInstitution,
    name: "Docente ajeno",
    email: `${username}@${ids.outsiderInstitution}.zynex.invalid`,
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
  await signIn("xdoc", username, "Prueba2026x");
});

afterAll(async () => {
  if (ids.assignment) {
    await db.delete(grades).where(eq(grades.assignmentId, ids.assignment));
    const subs = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(eq(submissions.assignmentId, ids.assignment));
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
    await db.delete(assignments).where(eq(assignments.id, ids.assignment));
  }
  if (ids.course) await db.delete(courseWeightings).where(eq(courseWeightings.courseId, ids.course));
  if (ids.outsiderInstitution) {
    await db.delete(users).where(eq(users.institutionId, ids.outsiderInstitution));
    await db.delete(institutions).where(eq(institutions.id, ids.outsiderInstitution));
  }
  await sql.end();
});

describe("flujo: calificar con rúbrica, borrador, publicar en lote y el alumno ve la nota", () => {
  it("Laura crea un proyecto con rúbrica (6 + 4 = 10 puntos) que penaliza 10 % la entrega tardía", async () => {
    const res = await call("laura", "POST", "/assignments", activityBody());
    expect(res.status).toBe(201);
    const a = await json<{ id: string; maxPoints: number; rubric: { id: string }[] }>(res);
    expect(a.maxPoints).toBe(10);
    ids.assignment = a.id;
  });

  it("a1 entrega tarde; Laura califica 9/10 en borrador: el alumno aún no la ve", async () => {
    await sleep(3500);
    const sent = await call("a1", "POST", `/my/assignments/${ids.assignment}/submissions`, {
      text: "Mi proyecto",
      links: [],
      comment: "",
      fileIds: [],
    });
    expect((await json<{ late: boolean }>(sent)).late).toBe(true);
    const a = await json<{ rubric: { id: string }[] }>(await call("laura", "GET", `/assignments/${ids.assignment}`));
    const [c1, c2] = a.rubric.map((c) => c.id);
    const saved = await call("laura", "PUT", "/grades", {
      assignmentId: ids.assignment,
      studentId: ids.a1,
      rubricScores: { [c1 as string]: 6, [c2 as string]: 3 },
      feedback: "Buen trabajo",
      privateNote: "Revisar ortografía",
      publish: false,
    });
    expect(saved.status).toBe(200);
    const g = await json<{ value: number; penaltyPct: number; published: boolean }>(saved);
    expect(g).toMatchObject({ penaltyPct: 10, published: false });
    expect(g.value).toBeCloseTo(8.1, 10);

    const mine = await json<{ grade: unknown; status: string }>(
      await call("a1", "GET", `/my/assignments/${ids.assignment}`),
    );
    expect(mine.grade).toBeNull();
    expect(mine.status).toBe("in_review");
  });

  it("publicación en lote: el alumno ve 8.1, la retroalimentación y nunca la observación privada", async () => {
    const inbox = await json<{ rows: { grade: { id: string } | null }[] }>(
      await call("laura", "GET", `/grading/inbox?assignmentId=${ids.assignment}&status=draft`),
    );
    const gradeIds = inbox.rows.flatMap((r) => (r.grade ? [r.grade.id] : []));
    expect(gradeIds).toHaveLength(1);
    expect(await json(await call("laura", "POST", "/grades/publish", { gradeIds }))).toEqual({ published: 1 });

    const res = await call("a1", "GET", `/my/assignments/${ids.assignment}`);
    const body = await res.text();
    expect(body).not.toContain("Revisar ortografía");
    const mine = JSON.parse(body) as { status: string; grade: { value: number; feedback: string } };
    expect(mine.status).toBe("graded");
    expect(mine.grade.value).toBeCloseTo(8.1, 10);
    expect(mine.grade.feedback).toBe("Buen trabajo");
  });

  it("la penalización queda congelada aunque el docente cambie el % después", async () => {
    const a = await json<{ dueAt: string; rubric: { id: string; name: string; description: string; max: number }[] }>(
      await call("laura", "GET", `/assignments/${ids.assignment}`),
    );
    const res = await call("laura", "PUT", `/assignments/${ids.assignment}`, {
      ...activityBody({ latePenaltyPct: 50, dueAt: a.dueAt }),
      rubric: a.rubric,
    });
    expect(res.status).toBe(200);
    const grades = await json<{ courses: { items: { assignmentId: string; value: number | null }[] }[] }>(
      await call("a1", "GET", "/my/grades"),
    );
    const item = grades.courses.flatMap((c) => c.items).find((i) => i.assignmentId === ids.assignment);
    expect(item?.value).toBeCloseTo(8.1, 10);
  });

  it("agregar un criterio a la rúbrica regresa la nota a borrador (el alumno deja de verla)", async () => {
    const a = await json<{ dueAt: string; rubric: { id: string; name: string; description: string; max: number }[] }>(
      await call("laura", "GET", `/assignments/${ids.assignment}`),
    );
    const res = await call("laura", "PUT", `/assignments/${ids.assignment}`, {
      ...activityBody({ dueAt: a.dueAt }),
      rubric: [...a.rubric, { name: "Exposición", description: "", max: 5 }],
    });
    expect(res.status).toBe(200);
    const g = await json<{ grade: { published: boolean; needsReview: boolean; points: number } }>(
      await call("laura", "GET", `/grades?assignmentId=${ids.assignment}&studentId=${ids.a1}`),
    );
    expect(g.grade).toMatchObject({ published: false, needsReview: true, points: 9 });
    expect(
      (await json<{ grade: unknown }>(await call("a1", "GET", `/my/assignments/${ids.assignment}`))).grade,
    ).toBeNull();
  });

  it("cero explícito sin entrega (registro manual) y exento no calificable (409)", async () => {
    const a = await json<{ rubric: { id: string }[] }>(await call("laura", "GET", `/assignments/${ids.assignment}`));
    const zeros = Object.fromEntries(a.rubric.map((c) => [c.id, 0]));
    const manual = await call("laura", "PUT", "/grades", {
      assignmentId: ids.assignment,
      studentId: ids.a2,
      rubricScores: zeros,
      publish: true,
    });
    expect(manual.status).toBe(200);
    expect((await json<{ value: number; gradedVersion: number | null }>(manual)).gradedVersion).toBeNull();

    await call("laura", "POST", `/assignments/${ids.assignment}/exemptions`, { studentId: ids.a3, exempt: true });
    const exempt = await call("laura", "PUT", "/grades", {
      assignmentId: ids.assignment,
      studentId: ids.a3,
      rubricScores: zeros,
      publish: true,
    });
    expect(exempt.status).toBe(409);
  });

  it("ponderación: debe sumar 100; el concentrado muestra el 0 explícito y el exento", async () => {
    expect(
      (
        await call("laura", "PUT", `/courses/${ids.course}/weighting`, {
          homework: 30,
          exams: 40,
          projects: 20,
          participation: 20,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call("laura", "PUT", `/courses/${ids.course}/weighting`, {
          homework: 25,
          exams: 40,
          projects: 25,
          participation: 10,
        })
      ).status,
    ).toBe(200);
    const book = await json<{
      weighting: { projects: number };
      students: { id: string; cells: { assignmentId: string; value: number | null; mark: string | null }[] }[];
    }>(await call("laura", "GET", `/courses/${ids.course}/gradebook`));
    expect(book.weighting.projects).toBe(25);
    const cell = (sid: string) =>
      book.students.find((s) => s.id === sid)?.cells.find((c) => c.assignmentId === ids.assignment);
    expect(cell(ids.a2)?.value).toBe(0);
    expect(cell(ids.a3)?.mark).toBe("EX");
  });
});

describe("autorización de calificación", () => {
  it("otro docente, un alumno y otra escuela no califican ni ven el concentrado", async () => {
    const body = { assignmentId: ids.assignment, studentId: ids.a1, points: 5, publish: true };
    expect((await call("roberto", "PUT", "/grades", body)).status).toBe(404);
    expect((await call("roberto", "GET", `/courses/${ids.course}/gradebook`)).status).toBe(404);
    expect((await call("xdoc", "GET", `/courses/${ids.course}/gradebook`)).status).toBe(404);
    expect(
      (
        await call("xdoc", "PUT", `/courses/${ids.course}/weighting`, {
          homework: 25,
          exams: 25,
          projects: 25,
          participation: 25,
        })
      ).status,
    ).toBe(404);
    expect((await call("a1", "PUT", "/grades", body)).status).toBe(403);
    expect((await call("a1", "GET", `/courses/${ids.course}/gradebook`)).status).toBe(403);
  });

  it("un alumno de otra clase no ve esta materia en sus calificaciones", async () => {
    const mine = await json<{ courses: { course: { id: string } }[] }>(await call("a5", "GET", "/my/grades"));
    expect(mine.courses.some((c) => c.course.id === ids.course)).toBe(false);
  });
});

describe("seguridad de calificación (revisión Fase 3)", () => {
  it("publicar en lote con un id ajeno no publica nada (404) y la nota propia sigue en borrador", async () => {
    const mine = await json<{ grade: { id: string; published: boolean } }>(
      await call("laura", "GET", `/grades?assignmentId=${ids.assignment}&studentId=${ids.a1}`),
    );
    expect(mine.grade.published).toBe(false);
    const res = await call("laura", "POST", "/grades/publish", { gradeIds: [mine.grade.id, randomUUID()] });
    expect(res.status).toBe(404);
    const after = await json<{ grade: { published: boolean } }>(
      await call("laura", "GET", `/grades?assignmentId=${ids.assignment}&studentId=${ids.a1}`),
    );
    expect(after.grade.published).toBe(false);
  });

  it("otro docente no consulta notas ni cambia la ponderación (404); un alumno no consulta notas (403)", async () => {
    expect((await call("roberto", "GET", `/grades?assignmentId=${ids.assignment}&studentId=${ids.a1}`)).status).toBe(
      404,
    );
    expect((await call("a1", "GET", `/grades?assignmentId=${ids.assignment}&studentId=${ids.a1}`)).status).toBe(403);
    const weights = { homework: 25, exams: 25, projects: 25, participation: 25 };
    expect((await call("roberto", "PUT", `/courses/${ids.course}/weighting`, weights)).status).toBe(404);
  });

  it("no se califica a un alumno que no es destinatario de la actividad (404)", async () => {
    const [a5] = await db.select({ id: users.id }).from(users).where(eq(users.username, "zx-2026-0005"));
    const res = await call("laura", "PUT", "/grades", {
      assignmentId: ids.assignment,
      studentId: a5?.id,
      points: 5,
      publish: true,
    });
    expect(res.status).toBe(404);
  });

  it("al exentar, el alumno deja de ver y contar su nota; al quitar el exento con nota, no puede reenviar", async () => {
    const before = await json<{ courses: { items: { assignmentId: string; value: number | null }[] }[] }>(
      await call("a2", "GET", "/my/grades"),
    );
    const item = () => before.courses.flatMap((c) => c.items).find((i) => i.assignmentId === ids.assignment);
    expect(item()?.value).toBe(0);

    await call("laura", "POST", `/assignments/${ids.assignment}/exemptions`, { studentId: ids.a2, exempt: true });
    const exempted = await json<{
      courses: { items: { assignmentId: string; value: number | null; status: string }[] }[];
    }>(await call("a2", "GET", "/my/grades"));
    const row = exempted.courses.flatMap((c) => c.items).find((i) => i.assignmentId === ids.assignment);
    expect(row).toMatchObject({ value: null, status: "exempt" });

    await call("laura", "POST", `/assignments/${ids.assignment}/exemptions`, { studentId: ids.a2, exempt: false });
    const resend = await call("a2", "POST", `/my/assignments/${ids.assignment}/submissions`, {
      text: "Entrega tardía después del cero",
      links: [],
      comment: "",
      fileIds: [],
    });
    expect(resend.status).toBe(409);
  });

  it("las plantillas de rúbrica no se comparten entre escuelas", async () => {
    const name = `PRUEBA plantilla ${ids.assignment.slice(0, 8)}`;
    const created = await call("laura", "POST", "/rubric-templates", {
      name,
      criteria: [{ name: "Contenido", description: "", max: 10 }],
    });
    expect(created.status).toBe(201);
    const other = await json<{ name: string }[]>(await call("xdoc", "GET", "/rubric-templates"));
    expect(other.some((t) => t.name === name)).toBe(false);
    await db.delete(rubricTemplates).where(eq(rubricTemplates.name, name));
  });
});
