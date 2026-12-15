/**
 * Integración de la Fase 2 (actividades, archivos y entregas) contra PostgreSQL y el almacenamiento S3 de desarrollo.
 * Recorre el flujo crítico 1 y 3 de AGENTS.md §14.5 y comprueba la autorización de cada módulo (otro docente, alumno no
 * inscrito, alumno ajeno → 404). Requiere `pnpm infra:up` y `pnpm db:seed`. Limpia lo que crea.
 */

import { randomUUID } from "node:crypto";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { createDatabase } from "./infrastructure/db/client";
import {
  accounts,
  assignments,
  courses,
  files,
  groups,
  institutions,
  subjects,
  submissions,
  submissionVersionFiles,
  submissionVersions,
  users,
} from "./infrastructure/db/schema";
import { createS3Client } from "./infrastructure/storage/s3-client";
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
const s3 = createS3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  accessKeyId: env.S3_ACCESS_KEY,
  secretAccessKey: env.S3_SECRET_KEY,
});

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();
const sessions: Record<string, string> = {};
const created = { assignmentId: "", fileIds: [] as string[] };
let mathA = "";
let termId = "";

async function signIn(username: string) {
  const res = await app.request("/api/auth/sign-in/username", {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ username, password: process.env.SEED_PASSWORD }),
  });
  expect(res.status, `inicio de sesión de ${username}`).toBe(200);
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

const call = (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(`/api/v1${path}`, {
    method,
    headers: { cookie: sessions[who] ?? "", origin: ORIGIN, "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const json = async <T>(res: Response) => (await res.json()) as T;

/** Sube un archivo como lo haría el navegador: pide la URL, hace PUT al almacenamiento y confirma. */
async function upload(who: string, name: string, content: Uint8Array, contentType: string) {
  const ticket = await json<{ fileId: string; uploadUrl: string; headers: Record<string, string> }>(
    await call(who, "POST", "/files/uploads", { name, sizeBytes: content.byteLength, contentType }),
  );
  created.fileIds.push(ticket.fileId);
  const put = await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: content });
  expect(put.status).toBe(200);
  return { fileId: ticket.fileId, confirm: await call(who, "POST", `/files/${ticket.fileId}/confirm`) };
}

beforeAll(async () => {
  const [row] = await db
    .select({ id: courses.id })
    .from(courses)
    .innerJoin(subjects, eq(subjects.id, courses.subjectId))
    .innerJoin(groups, eq(groups.id, courses.groupId))
    .where(eq(subjects.name, "Matemáticas"));
  if (!row) throw new Error("Falta el seed de desarrollo: ejecuta `pnpm db:seed`.");
  for (const [key, username] of [
    ["laura", "DOC-0142"],
    ["roberto", "DOC-0157"],
    ["a1", "ZX-2026-0001"],
    ["a2", "ZX-2026-0002"],
    ["a3", "ZX-2026-0003"],
    ["a5", "ZX-2026-0005"],
  ] as const) {
    sessions[key] = await signIn(username);
  }
  const mine = await json<{ id: string; subject: { name: string }; group: { name: string } }[]>(
    await call("laura", "GET", "/courses"),
  );
  mathA = mine.find((c) => c.subject.name === "Matemáticas" && c.group.name === "A")?.id ?? "";
  termId = (await json<{ id: string }[]>(await call("laura", "GET", "/terms")))[0]?.id ?? "";
});

afterAll(async () => {
  if (created.assignmentId) {
    const subs = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(eq(submissions.assignmentId, created.assignmentId));
    const subIds = subs.map((s) => s.id);
    if (subIds.length) {
      const versions = await db
        .select({ id: submissionVersions.id })
        .from(submissionVersions)
        .where(inArray(submissionVersions.submissionId, subIds));
      if (versions.length) {
        await db.delete(submissionVersionFiles).where(
          inArray(
            submissionVersionFiles.versionId,
            versions.map((v) => v.id),
          ),
        );
      }
      await db.delete(submissionVersions).where(inArray(submissionVersions.submissionId, subIds));
      await db.delete(submissions).where(inArray(submissions.id, subIds));
    }
    await db.delete(assignments).where(eq(assignments.id, created.assignmentId));
  }
  if (created.fileIds.length) {
    const rows = await db.select().from(files).where(inArray(files.id, created.fileIds));
    for (const f of rows) await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: f.storageKey }));
    await db.delete(files).where(inArray(files.id, created.fileIds));
  }
  if (outsider.institutionId) {
    await db.delete(users).where(eq(users.institutionId, outsider.institutionId));
    await db.delete(institutions).where(eq(institutions.id, outsider.institutionId));
  }
  await sql.end();
});

describe("flujo: el docente publica, el alumno entrega y recibe folio", () => {
  it("Laura crea y publica una actividad en Matemáticas A", async () => {
    const res = await call("laura", "POST", "/assignments", {
      courseId: mathA,
      termId,
      kind: "homework",
      title: "Prueba de integración",
      instructions: "Resuelve los ejercicios.",
      publication: "published",
      publishAt: null,
      availableFrom: new Date(Date.now() - 60_000).toISOString(),
      dueAt: inDays(2),
      closesAt: null,
      submissionModes: ["files", "text"],
      maxAttempts: 2,
      latePolicy: "allow",
      latePenaltyPct: 0,
      recipients: { mode: "group" },
      evaluation: "numeric",
      maxPoints: 10,
      links: [],
      fileIds: [],
    });
    expect(res.status).toBe(201);
    created.assignmentId = (await json<{ id: string }>(res)).id;
  });

  it("otro docente y un alumno no inscrito no ven la actividad (404)", async () => {
    expect((await call("roberto", "GET", `/assignments/${created.assignmentId}`)).status).toBe(404);
    expect((await call("roberto", "GET", `/assignments/${created.assignmentId}/roster`)).status).toBe(404);
    expect((await call("a5", "GET", `/my/assignments/${created.assignmentId}`)).status).toBe(404);
    expect((await call("a1", "GET", `/assignments/${created.assignmentId}`)).status).toBe(403);
  });

  it("rechaza un ejecutable renombrado a .pdf y acepta un PDF real", async () => {
    const fake = await upload("a1", "tarea.pdf", new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03]), "application/pdf");
    expect(fake.confirm.status).toBe(422);
    const real = await upload("a1", "tarea.pdf", new TextEncoder().encode("%PDF-1.7\n%prueba"), "application/pdf");
    expect(real.confirm.status).toBe(200);
  });

  it("el borrador no cuenta; el envío da folio; el reintento con la misma Idempotency-Key no duplica", async () => {
    const fileId = created.fileIds.at(-1) ?? "";
    const content = { text: "Mis respuestas", links: [], comment: "", fileIds: [fileId] };
    expect((await call("a1", "PUT", `/my/assignments/${created.assignmentId}/draft`, content)).status).toBe(204);
    const roster = await json<{ rows: { student: { username: string }; versions: number; status: string }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    expect(roster.rows.find((r) => r.student.username === "ZX-2026-0001")).toMatchObject({
      versions: 0,
      status: "pending",
    });

    const key = { "idempotency-key": `prueba-${created.assignmentId}` };
    const first = await call("a1", "POST", `/my/assignments/${created.assignmentId}/submissions`, content, key);
    expect(first.status).toBe(201);
    const receipt = await json<{ receiptNumber: string; versionNumber: number }>(first);
    expect(receipt.receiptNumber).toMatch(/^ZX-\d{4}-\d{6}$/);
    const retry = await json<{ receiptNumber: string }>(
      await call("a1", "POST", `/my/assignments/${created.assignmentId}/submissions`, content, key),
    );
    expect(retry.receiptNumber).toBe(receipt.receiptNumber);
  });

  it("segunda versión permitida; la tercera excede los intentos (409)", async () => {
    const content = { text: "Versión 2", links: [], comment: "", fileIds: [] };
    expect((await call("a1", "POST", `/my/assignments/${created.assignmentId}/submissions`, content)).status).toBe(201);
    const third = await call("a1", "POST", `/my/assignments/${created.assignmentId}/submissions`, content);
    expect(third.status).toBe(409);
    expect((await json<{ error: { details: { reason: string } } }>(third)).error.details.reason).toBe(
      "NO_ATTEMPTS_LEFT",
    );
  });

  it("el docente descarga el archivo; otro alumno no puede (404)", async () => {
    const roster = await json<{ rows: { student: { username: string }; submissionId: string | null }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    const submissionId = roster.rows.find((r) => r.student.username === "ZX-2026-0001")?.submissionId ?? "";
    const detail = await json<{ versions: { files: { id: string }[] }[] }>(
      await call("laura", "GET", `/submissions/${submissionId}`),
    );
    expect(detail.versions).toHaveLength(2);
    const fileId = detail.versions[0]?.files[0]?.id ?? "";
    const link = await json<{ url: string }>(
      await call("laura", "GET", `/submissions/${submissionId}/files/${fileId}/url`),
    );
    expect((await fetch(link.url)).status).toBe(200);
    expect((await call("a2", "GET", `/submissions/${submissionId}/files/${fileId}/url`)).status).toBe(404);
    expect((await call("roberto", "GET", `/submissions/${submissionId}`)).status).toBe(404);
  });

  it("corrección: nuevo plazo, se envía la versión 3 sin contar intentos y se conservan las anteriores", async () => {
    const roster = await json<{ rows: { student: { username: string }; submissionId: string | null }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    const submissionId = roster.rows.find((r) => r.student.username === "ZX-2026-0001")?.submissionId ?? "";
    const revision = { instructions: "Corrige el ejercicio 3.", dueAt: inDays(1) };
    expect((await call("laura", "POST", `/submissions/${submissionId}/revision`, revision)).status).toBe(204);
    const mine = await json<{ status: string; decision: { allowed: boolean } }>(
      await call("a1", "GET", `/my/assignments/${created.assignmentId}`),
    );
    expect(mine).toMatchObject({ status: "revision_requested", decision: { allowed: true } });
    const v3 = await call("a1", "POST", `/my/assignments/${created.assignmentId}/submissions`, {
      text: "Corregido",
      links: [],
      comment: "",
      fileIds: [],
    });
    expect((await json<{ versionNumber: number }>(v3)).versionNumber).toBe(3);
  });

  it("exento: el alumno no puede entregar y la actividad con entregas no se puede borrar", async () => {
    const roster = await json<{ rows: { student: { id: string; username: string } }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    const a3 = roster.rows.find((r) => r.student.username === "ZX-2026-0003")?.student.id ?? "";
    expect(
      (await call("laura", "POST", `/assignments/${created.assignmentId}/exemptions`, { studentId: a3, exempt: true }))
        .status,
    ).toBe(204);
    const blocked = await call("a3", "POST", `/my/assignments/${created.assignmentId}/submissions`, {
      text: "x",
      links: [],
      comment: "",
      fileIds: [],
    });
    expect(blocked.status).toBe(409);
    expect((await call("laura", "DELETE", `/assignments/${created.assignmentId}`)).status).toBe(409);
  });
});

/** Escuela ajena con un docente y un alumno (AGENTS §14.3). */
const outsider = { institutionId: "" };
async function createOutsiders() {
  outsider.institutionId = randomUUID();
  await db.insert(institutions).values({ id: outsider.institutionId, name: "Escuela ajena (prueba F2)" });
  const hash = await hashPassword("Prueba2026x");
  for (const [key, role] of [
    ["xdoc", "teacher"],
    ["xalu", "student"],
  ] as const) {
    const id = randomUUID();
    const username = `t-${key}-${outsider.institutionId.slice(0, 8)}`;
    await db.insert(users).values({
      id,
      institutionId: outsider.institutionId,
      name: `Ajeno ${key}`,
      email: `${username}@${outsider.institutionId}.zynex.invalid`,
      username,
      displayUsername: username,
      role,
      mustChangePassword: false,
    });
    await db
      .insert(accounts)
      .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
    const res = await app.request("/api/auth/sign-in/username", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ username, password: "Prueba2026x" }),
    });
    sessions[key] = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
  }
}

describe("seguridad de archivos y entregas (revisión Fase 2)", () => {
  it("otra escuela no ve la actividad, la entrega ni sus archivos (404)", async () => {
    await createOutsiders();
    const roster = await json<{ rows: { student: { username: string }; submissionId: string | null }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    const submissionId = roster.rows.find((r) => r.student.username === "ZX-2026-0001")?.submissionId ?? "";
    const fileId = created.fileIds.at(-1) ?? "";
    expect((await call("xdoc", "GET", `/assignments/${created.assignmentId}`)).status).toBe(404);
    expect((await call("xdoc", "GET", `/submissions/${submissionId}`)).status).toBe(404);
    expect((await call("xdoc", "GET", `/submissions/${submissionId}/files/${fileId}/url`)).status).toBe(404);
    expect((await call("xalu", "GET", `/my/assignments/${created.assignmentId}`)).status).toBe(404);
  });

  it("un alumno no puede adjuntar el archivo de otro ni uno sin confirmar (422)", async () => {
    const othersFile = created.fileIds.at(-1) ?? "";
    const content = (fileIds: string[]) => ({ text: "", links: [], comment: "", fileIds });
    const path = `/my/assignments/${created.assignmentId}/submissions`;
    expect((await call("a2", "POST", path, content([othersFile]))).status).toBe(422);
    const pending = await json<{ fileId: string }>(
      await call("a2", "POST", "/files/uploads", { name: "sin-subir.pdf", sizeBytes: 100 }),
    );
    created.fileIds.push(pending.fileId);
    expect((await call("a2", "POST", path, content([pending.fileId]))).status).toBe(422);
  });

  it("tras confirmar, volver a subir con la misma URL no cambia el archivo; la descarga es adjunto con tipo del servidor", async () => {
    const original = new TextEncoder().encode("%PDF-1.7\n%original");
    const ticket = await json<{ fileId: string; uploadUrl: string; headers: Record<string, string> }>(
      await call("a2", "POST", "/files/uploads", { name: "tarea2.pdf", sizeBytes: original.byteLength }),
    );
    created.fileIds.push(ticket.fileId);
    await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: original });
    expect((await call("a2", "POST", `/files/${ticket.fileId}/confirm`)).status).toBe(200);
    const swapped = new TextEncoder().encode("<html>xxxxxxxxxx</html>".padEnd(original.byteLength, " "));
    await fetch(ticket.uploadUrl, {
      method: "PUT",
      headers: ticket.headers,
      body: swapped.slice(0, original.byteLength),
    });

    const receipt = await call("a2", "POST", `/my/assignments/${created.assignmentId}/submissions`, {
      text: "",
      links: [],
      comment: "",
      fileIds: [ticket.fileId],
    });
    expect(receipt.status).toBe(201);
    const roster = await json<{ rows: { student: { username: string }; submissionId: string | null }[] }>(
      await call("laura", "GET", `/assignments/${created.assignmentId}/roster`),
    );
    const submissionId = roster.rows.find((r) => r.student.username === "ZX-2026-0002")?.submissionId ?? "";
    const link = await json<{ url: string }>(
      await call("laura", "GET", `/submissions/${submissionId}/files/${ticket.fileId}/url`),
    );
    const download = await fetch(link.url);
    expect(await download.text()).toBe("%PDF-1.7\n%original");
    expect(download.headers.get("content-disposition")).toMatch(/^attachment/);
    expect(download.headers.get("content-type")).toBe("application/pdf");
  });
});
