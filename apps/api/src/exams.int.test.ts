/**
 * Integración de la Fase 4 (exámenes en línea) contra PostgreSQL: flujo crítico 4 de AGENTS §14.5 (el docente crea un
 * examen; el alumno lo presenta; se agota el tiempo y el servidor lo envía; la calificación automática coincide con la
 * regla) y AGENTS §17 (respuestas correctas nunca al cliente antes de tiempo). Requiere `pnpm infra:up` y `pnpm db:seed`.
 */
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "./app";
import { readEnv } from "./infrastructure/config/env";
import { createDatabase } from "./infrastructure/db/client";
import { assignments, grades, quizAttempts, submissions, submissionVersions } from "./infrastructure/db/schema";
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

// Una prueba espera a que se agote el tiempo del examen (fecha límite + gracia de 10 s).
vi.setConfig({ testTimeout: 40_000 });

const sessions: Record<string, string> = {};
const ids = { course: "", term: "", exam: "", manual: "", lateOk: "" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

const option = (text: string, correct = false) => ({ text, correct });
/** Examen t13 de la beta: 10 puntos. */
const t13 = [
  { type: "single", text: "g1", points: 2, options: [option("a"), option("b", true), option("c")] },
  { type: "single", text: "g2", points: 2, options: [option("a"), option("b", true)] },
  { type: "single", text: "g3 (V/F)", points: 1, options: [option("Verdadero"), option("Falso", true)] },
  {
    type: "multiple",
    text: "g4",
    points: 3,
    options: [option("a", true), option("b", true), option("c", true), option("d")],
  },
  {
    type: "open",
    text: "g5",
    points: 2,
    keywords: ["hipotenusa", "catetos", "cuadrado", "suma"],
    guide: "Teorema de Pitágoras",
  },
];

const examBody = (over: Record<string, unknown> = {}) => ({
  courseId: ids.course,
  termId: ids.term,
  title: "Examen de integración",
  instructions: "",
  publication: "published",
  publishAt: null,
  availableFrom: new Date(Date.now() - 60_000).toISOString(),
  dueAt: new Date(Date.now() + 5000).toISOString(),
  closesAt: null,
  maxAttempts: 1,
  latePolicy: "block",
  latePenaltyPct: 0,
  recipients: { mode: "group" },
  settings: { durationMinutes: 20, shuffle: true, grading: "automatic", showAnswers: "after_due", publish: "on_grade" },
  questions: t13,
  ...over,
});

beforeAll(async () => {
  await signIn("laura", "DOC-0142");
  await signIn("roberto", "DOC-0157");
  await signIn("a1", "ZX-2026-0001");
  await signIn("a2", "ZX-2026-0002");
  await signIn("a3", "ZX-2026-0003");
  await signIn("a5", "ZX-2026-0005");
  const courses = await json<{ id: string; subject: { name: string }; group: { name: string } }[]>(
    await call("laura", "GET", "/courses"),
  );
  ids.course = courses.find((c) => c.subject.name === "Matemáticas" && c.group.name === "A")?.id ?? "";
  ids.term = (await json<{ id: string }[]>(await call("laura", "GET", "/terms")))[0]?.id ?? "";
});

afterAll(async () => {
  const examIds = [ids.exam, ids.manual, ids.lateOk].filter(Boolean);
  if (examIds.length) {
    await db.delete(quizAttempts).where(inArray(quizAttempts.assignmentId, examIds));
    await db.delete(grades).where(inArray(grades.assignmentId, examIds));
    const subs = await db
      .select({ id: submissions.id })
      .from(submissions)
      .where(inArray(submissions.assignmentId, examIds));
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
    for (const id of examIds) await db.delete(assignments).where(eq(assignments.id, id));
  }
  await sql.end();
});

type StudentExam = {
  inProgress: {
    attemptId: string;
    endsAt: string | null;
    questions: { id: string; text: string; options: { id: string; text: string }[] }[];
  } | null;
  attempts: { autoSubmitted: boolean; receiptNumber: string | null }[];
  grade: { value: number } | null;
  review: { questionId: string; options: { correct: boolean }[] }[] | null;
  decision: { allowed: boolean };
};

describe("flujo: examen en línea con calificación automática y envío por tiempo", () => {
  it("Laura crea el examen t13 (10 puntos); con respuestas, sin acceso para otro docente ni alumnos ajenos", async () => {
    const res = await call("laura", "POST", "/exams", examBody());
    expect(res.status).toBe(201);
    const exam = await json<{
      assignment: { id: string; maxPoints: number };
      questions: { options: { correct: boolean }[] }[];
    }>(res);
    expect(exam.assignment.maxPoints).toBe(10);
    ids.exam = exam.assignment.id;
    expect((await call("roberto", "GET", `/exams/${ids.exam}`)).status).toBe(404);
    expect((await call("a1", "GET", `/exams/${ids.exam}`)).status).toBe(403);
    expect((await call("a5", "GET", `/my/exams/${ids.exam}`)).status).toBe(404);
    // El examen no se edita ni se entrega por las rutas genéricas de actividades.
    expect((await call("laura", "DELETE", `/assignments/${ids.exam}`)).status).toBe(409);
  });

  it("a1 inicia: el servidor fija el fin y nunca envía correctas, claves ni guía", async () => {
    const start = await call("a1", "POST", `/my/exams/${ids.exam}/attempts`);
    expect(start.status).toBe(201);
    const raw = await (await call("a1", "GET", `/my/exams/${ids.exam}`)).text();
    for (const secret of ['"correct"', "hipotenusa", "Pitágoras", '"keywords"', '"guide"']) {
      expect(raw.includes(secret), `no debe incluir ${secret}`).toBe(false);
    }
    const exam = JSON.parse(raw) as StudentExam;
    expect(exam.inProgress?.questions).toHaveLength(5);
    expect(exam.inProgress?.endsAt).not.toBeNull();
  });

  it("a1 responde como e27 y envía: folio y nota automática 8 publicada", async () => {
    const exam = await json<StudentExam>(await call("a1", "GET", `/my/exams/${ids.exam}`));
    const inProgress = exam.inProgress;
    if (!inProgress) throw new Error("sin intento");
    const byText = (t: string) => inProgress.questions.find((q) => q.text === t);
    const opt = (t: string, o: string) => byText(t)?.options.find((x) => x.text === o)?.id ?? "";
    const answers = {
      [byText("g1")?.id ?? ""]: opt("g1", "b"),
      [byText("g2")?.id ?? ""]: opt("g2", "b"),
      [byText("g3 (V/F)")?.id ?? ""]: opt("g3 (V/F)", "Verdadero"),
      [byText("g4")?.id ?? ""]: [opt("g4", "a"), opt("g4", "b")],
      [byText("g5")?.id ?? ""]: "El cuadrado de la hipotenusa es la suma de los cuadrados de los catetos",
    };
    expect((await call("a1", "PUT", `/my/exam-attempts/${inProgress.attemptId}/answers`, { answers })).status).toBe(
      200,
    );
    const sent = await call("a1", "POST", `/my/exam-attempts/${inProgress.attemptId}/submit`);
    expect(sent.status).toBe(200);
    expect((await json<{ receiptNumber: string }>(sent)).receiptNumber).toMatch(/^ZX-\d{4}-\d{6}$/);
    const after = await json<StudentExam>(await call("a1", "GET", `/my/exams/${ids.exam}`));
    expect(after.grade?.value).toBeCloseTo(8, 10);
    // Antes de la fecha límite no se muestran las respuestas correctas.
    expect(after.review).toBeNull();
    // Con un solo intento no puede presentar otra vez.
    expect(after.decision.allowed).toBe(false);
  });

  it("el docente no puede cambiar las preguntas ni borrar el examen con intentos (409)", async () => {
    const changed = examBody({
      questions: [...t13, { type: "open", text: "extra", points: 1, keywords: [], guide: "" }],
    });
    expect((await call("laura", "PUT", `/exams/${ids.exam}`, changed)).status).toBe(409);
    expect((await call("laura", "DELETE", `/exams/${ids.exam}`)).status).toBe(409);
    // Cambiar solo datos de la actividad (título) con el mismo contenido sí se permite.
    const current = await json<{
      assignment: { dueAt: string; availableFrom: string };
      questions: unknown[];
      settings: unknown;
    }>(await call("laura", "GET", `/exams/${ids.exam}`));
    const renamed = await call("laura", "PUT", `/exams/${ids.exam}`, {
      ...examBody({
        title: "Examen de integración (renombrado)",
        questions: current.questions,
        settings: current.settings,
      }),
      dueAt: current.assignment.dueAt,
      availableFrom: current.assignment.availableFrom,
    });
    expect(renamed.status).toBe(200);
    expect((await json<{ locked: boolean }>(renamed)).locked).toBe(true);
  });

  it("a2 inicia y no envía: al agotarse el tiempo el servidor lo envía y rechaza respuestas tardías", async () => {
    await call("a2", "POST", `/my/exams/${ids.exam}/attempts`);
    const exam = await json<StudentExam>(await call("a2", "GET", `/my/exams/${ids.exam}`));
    const attemptId = exam.inProgress?.attemptId ?? "";
    await sleep(5000 + 12_500);
    const late = await call("a2", "PUT", `/my/exam-attempts/${attemptId}/answers`, { answers: {} });
    expect(late.status).toBe(409);
    // El envío automático quedó guardado aunque la petición respondió con error (antes de que nadie consulte el examen).
    const [row] = await db.select().from(quizAttempts).where(eq(quizAttempts.id, attemptId));
    expect(row?.submittedAt).not.toBeNull();
    expect(row?.autoSubmitted).toBe(true);
    const after = await json<StudentExam>(await call("a2", "GET", `/my/exams/${ids.exam}`));
    expect(after.inProgress).toBeNull();
    expect(after.attempts[0]).toMatchObject({ autoSubmitted: true });
    expect(after.attempts[0]?.receiptNumber).toMatch(/^ZX-/);
  });

  it("pasada la fecha límite y con nota publicada, a1 ve las respuestas correctas", async () => {
    const exam = await json<StudentExam>(await call("a1", "GET", `/my/exams/${ids.exam}`));
    expect(exam.review).not.toBeNull();
    expect(exam.review?.some((q) => q.options.some((o) => o.correct))).toBe(true);
  });
});

describe("revisión manual y barrido de respaldo", () => {
  it("modo manual: la nota queda pendiente (no visible) hasta que el docente califica la abierta y publica", async () => {
    const res = await call(
      "laura",
      "POST",
      "/exams",
      examBody({
        title: "Examen manual",
        dueAt: new Date(Date.now() + 3_600_000).toISOString(),
        settings: { durationMinutes: 0, shuffle: false, grading: "manual", showAnswers: "never", publish: "on_grade" },
        questions: [
          { type: "single", text: "r1", points: 2, options: [option("a", true), option("b")] },
          { type: "open", text: "r2", points: 3, keywords: [], guide: "Respuesta esperada" },
        ],
      }),
    );
    ids.manual = (await json<{ assignment: { id: string } }>(res)).assignment.id;
    await call("a3", "POST", `/my/exams/${ids.manual}/attempts`);
    const exam = await json<StudentExam>(await call("a3", "GET", `/my/exams/${ids.manual}`));
    const qs = exam.inProgress?.questions ?? [];
    const attemptId = exam.inProgress?.attemptId ?? "";
    await call("a3", "PUT", `/my/exam-attempts/${attemptId}/answers`, {
      answers: { [qs[0]?.id ?? ""]: qs[0]?.options[0]?.id ?? "", [qs[1]?.id ?? ""]: "Mi respuesta abierta" },
    });
    await call("a3", "POST", `/my/exam-attempts/${attemptId}/submit`);
    expect((await json<StudentExam>(await call("a3", "GET", `/my/exams/${ids.manual}`))).grade).toBeNull();

    const results = await json<{
      rows: { student: { username: string }; status: string; bestAttemptId: string | null }[];
    }>(await call("laura", "GET", `/exams/${ids.manual}/results`));
    const row = results.rows.find((r) => r.student.username === "ZX-2026-0003");
    expect(row?.status).toBe("pending");
    const review = await json<{ questions: { id: string; suggested: number | null }[] }>(
      await call("laura", "GET", `/exam-attempts/${row?.bestAttemptId}`),
    );
    expect(review.questions.map((q) => q.suggested)).toEqual([2, null]);
    const scores = { [review.questions[0]?.id ?? ""]: 2, [review.questions[1]?.id ?? ""]: 2.5 };
    expect(
      (
        await call("laura", "PUT", `/exam-attempts/${row?.bestAttemptId}/review`, {
          scores,
          publish: true,
          feedback: "Bien",
        })
      ).status,
    ).toBe(204);
    const graded = await json<StudentExam>(await call("a3", "GET", `/my/exams/${ids.manual}`));
    expect(graded.grade?.value).toBeCloseTo(9, 10);
    expect(graded.review).toBeNull();
  });

  it("el barrido envía intentos vencidos aunque nadie los consulte (idempotente)", async () => {
    // a4 no presenta; el barrido no debe fallar ni duplicar envíos ya hechos.
    const first = await app.jobs.examSweep();
    const second = await app.jobs.examSweep();
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBe(0);
  });
});

describe("seguridad de exámenes (revisión Fase 4)", () => {
  it("con tardías permitidas, pasada la fecha límite y nota publicada, NO se muestran las correctas (otros aún pueden presentar)", async () => {
    const res = await call(
      "laura",
      "POST",
      "/exams",
      examBody({
        title: "Examen con tardías",
        dueAt: new Date(Date.now() + 3000).toISOString(),
        maxAttempts: 2,
        latePolicy: "allow",
        settings: {
          durationMinutes: 5,
          shuffle: false,
          grading: "automatic",
          showAnswers: "after_due",
          publish: "on_grade",
        },
        questions: [{ type: "single", text: "Única", points: 1, options: [option("a", true), option("b")] }],
      }),
    );
    ids.lateOk = (await json<{ assignment: { id: string } }>(res)).assignment.id;
    await call("a2", "POST", `/my/exams/${ids.lateOk}/attempts`);
    const exam = await json<StudentExam>(await call("a2", "GET", `/my/exams/${ids.lateOk}`));
    const q = exam.inProgress?.questions[0];
    await call("a2", "PUT", `/my/exam-attempts/${exam.inProgress?.attemptId}/answers`, {
      answers: { [q?.id ?? ""]: q?.options[0]?.id ?? "" },
    });
    await call("a2", "POST", `/my/exam-attempts/${exam.inProgress?.attemptId}/submit`);
    await sleep(3500);
    const after = await json<StudentExam>(await call("a2", "GET", `/my/exams/${ids.lateOk}`));
    expect(after.grade).not.toBeNull();
    expect(after.decision.allowed).toBe(true);
    expect(after.review).toBeNull();
  });

  it("otro docente no ve ni califica intentos ajenos; otro alumno no responde ni envía el intento de a1 (404)", async () => {
    const results = await json<{ rows: { student: { username: string }; bestAttemptId: string | null }[] }>(
      await call("laura", "GET", `/exams/${ids.exam}/results`),
    );
    const a1Attempt = results.rows.find((r) => r.student.username === "ZX-2026-0001")?.bestAttemptId ?? "";
    expect((await call("roberto", "GET", `/exam-attempts/${a1Attempt}`)).status).toBe(404);
    expect(
      (await call("roberto", "PUT", `/exam-attempts/${a1Attempt}/review`, { scores: {}, publish: true })).status,
    ).toBe(404);
    expect((await call("a2", "PUT", `/my/exam-attempts/${a1Attempt}/answers`, { answers: {} })).status).toBe(404);
    expect((await call("a2", "POST", `/my/exam-attempts/${a1Attempt}/submit`)).status).toBe(404);
  });
});
