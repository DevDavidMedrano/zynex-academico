import type { Context, Next } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { DrizzleAuditTrail } from "./infrastructure/audit/drizzle-audit-trail";
import { SystemClock } from "./infrastructure/clock/system-clock";
import type { Env } from "./infrastructure/config/env";
import type { Database } from "./infrastructure/db/client";
import { createDbContext } from "./infrastructure/db/db-context";
import { UuidGenerator } from "./infrastructure/ids/uuid-generator";
import { NoopScheduler } from "./infrastructure/jobs/noop-scheduler";
import { CryptoRandomizer } from "./infrastructure/random/crypto-randomizer";
import { PostgresRateLimiter } from "./infrastructure/rate-limit/postgres-rate-limiter";
import { createS3Client } from "./infrastructure/storage/s3-client";
import type { DirectoryUser, UserDirectory } from "./modules/academic";
import { createAcademicModule } from "./modules/academic/academic.module";
import type { CourseAccess, GradeHooks, SubmissionActivity } from "./modules/assignments";
import { createAssignmentsModule } from "./modules/assignments/assignments.module";
import { createAttendanceModule } from "./modules/attendance/attendance.module";
import { createExamsModule } from "./modules/exams/exams.module";
import { createFilesModule } from "./modules/files/files.module";
import { createGradingModule } from "./modules/grading/grading.module";
import { normalizeUsername, type UserAccount } from "./modules/identity";
import { createIdentityModule } from "./modules/identity/identity.module";
import { createInstitutionsModule } from "./modules/institutions/institutions.module";
import { createMessagingModule } from "./modules/messaging/messaging.module";
import { createReportsModule } from "./modules/reports/reports.module";
import { createSubmissionsModule } from "./modules/submissions/submissions.module";
import { createSystemModule } from "./modules/system/system.module";
import { createRouter } from "./presentation/http/create-router";
import { createErrorHandler, notFoundHandler } from "./presentation/http/error-handler";
import { originGuard } from "./presentation/http/origin-guard";
import { requestLogger } from "./presentation/http/request-logger";
import type { Actor } from "./shared/kernel/actor";
import { NotFoundError } from "./shared/kernel/domain-error";
import type { JobScheduler } from "./shared/kernel/job-scheduler";
import type { Logger } from "./shared/kernel/logger";

export interface AppDeps {
  env: Env;
  logger: Logger;
  db: Database;
  sql: Parameters<typeof createSystemModule>[0]["sql"];
  version: string;
  /** Trabajos programados (pg-boss en el servidor; sin programador en pruebas, donde basta la comprobación al leer). */
  jobs?: JobScheduler;
}

/**
 * Raíz de composición: crea dependencias compartidas y monta cada módulo con su función create<X>Module,
 * en orden de dependencias. Es el único archivo que puede importar *.module.ts.
 */
export function createApp({ env, logger, db, sql, version, jobs = new NoopScheduler() }: AppDeps) {
  const clock = new SystemClock();
  const ids = new UuidGenerator();
  // Un único contexto de BD para todos los módulos: así una importación (academic) que crea usuarios (identity)
  // comparte una sola transacción.
  const dbContext = createDbContext(db);
  const audit = new DrizzleAuditTrail(dbContext);
  const rateLimiter = new PostgresRateLimiter(dbContext, clock);

  const system = createSystemModule({ sql, storageEndpoint: env.S3_ENDPOINT, clock, version });
  const identity = createIdentityModule({
    db,
    dbContext,
    clock,
    ids,
    audit,
    auth: {
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
      trustedOrigins: [env.WEB_ORIGIN],
      production: env.NODE_ENV === "production",
      trustedProxies: env.TRUSTED_PROXIES,
    },
  });

  const institutions = createInstitutionsModule({ dbContext, guards: identity.guards, audit, ids });

  // Lo que el módulo académico necesita de identidad (matrículas, docentes, alumnos y altas por importación).
  const toDirectoryUser = (u: UserAccount): DirectoryUser => ({
    id: u.id,
    username: u.username,
    displayUsername: u.displayUsername,
    fullName: u.fullName,
    role: u.role,
    active: u.active,
  });
  const directory: UserDirectory = {
    findByIds: async (institutionId, userIds) =>
      (await identity.api.findUsersByIds(institutionId, userIds)).map(toDirectoryUser),
    findByUsername: async (institutionId, username) => {
      const user = await identity.api.findUserByUsername(institutionId, username);
      return user ? toDirectoryUser(user) : null;
    },
    findByUsernames: async (institutionId, usernames) =>
      (await identity.api.findUsersByUsernames(institutionId, usernames)).map(toDirectoryUser),
    takenUsernames: async (usernames) => new Set(await identity.api.existingUsernames(usernames)),
    normalizeUsername,
    provision: async (actor, input) => (await identity.api.createUser.execute(actor, input)).credential,
  };
  const academic = createAcademicModule({ dbContext, guards: identity.guards, audit, ids, directory });

  // ---------- Fase 2: archivos, actividades y entregas ----------
  const settingsOf = (actor: Actor) => institutions.api.getSettings.execute(actor);
  const files = createFilesModule({
    dbContext,
    guards: identity.guards,
    s3: createS3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      accessKeyId: env.S3_ACCESS_KEY,
      secretAccessKey: env.S3_SECRET_KEY,
    }),
    bucket: env.S3_BUCKET,
    publicUrl: { internal: env.S3_ENDPOINT, public: env.S3_PUBLIC_URL },
    limits: { get: async (actor) => settingsOf(actor) },
    clock,
    ids,
    rateLimiter,
  });
  const courseAccess: CourseAccess = {
    courses: async (institutionId, filter) =>
      (await academic.api.courseViews(institutionId, filter)).map((v) => ({
        id: v.id,
        teacherId: v.teacher.id,
        subject: v.subject.name,
        group: v.group.name,
      })),
    enrolledStudentIds: academic.api.enrolledStudentIds,
    isEnrolled: academic.api.isEnrolled,
  };
  const peopleNames = async (institutionId: string, userIds: readonly string[]) =>
    new Map(
      (await identity.api.findUsersByIds(institutionId, userIds)).map((u) => [
        u.id,
        { fullName: u.fullName, username: u.displayUsername },
      ]),
    );

  // ---------- Fase 5a: avisos, mensajes y notificaciones (el Notifier lo usan los demás módulos) ----------
  const messaging = createMessagingModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    ids,
    rateLimiter,
    collab: {
      ...courseAccess,
      names: peopleNames,
      activeUserIds: (actor, roles) => identity.api.activeUserIds(actor.institutionId, roles),
    },
  });
  const notifier = messaging.notifier;
  const attendance = createAttendanceModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    collab: {
      courses: courseAccess.courses,
      enrolledStudentIds: courseAccess.enrolledStudentIds,
      names: peopleNames,
      settings: async (actor) => {
        const s = await settingsOf(actor);
        return { timezone: s.timezone, attendanceThreshold: s.attendanceThreshold, currentTermId: s.currentTermId };
      },
      terms: async (actor) => institutions.api.listTerms.execute(actor),
    },
  });
  // Actividades y entregas se necesitan mutuamente; la referencia se resuelve al atender la petición.
  let submissionsApi: SubmissionActivity | undefined;
  const activity = (): SubmissionActivity => {
    if (!submissionsApi) throw new Error("El módulo de entregas aún no está listo.");
    return submissionsApi;
  };
  // Calificación protege la edición de actividades y recalcula notas al cambiar la rúbrica (referencia tardía).
  let gradeHooks: GradeHooks | undefined;
  let gradingApi: ReturnType<typeof createGradingModule>["api"] | undefined;
  const hooks = (): GradeHooks => {
    if (!gradeHooks) throw new Error("El módulo de calificaciones aún no está listo.");
    return gradeHooks;
  };
  const assignments = createAssignmentsModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    ids,
    courses: courseAccess,
    terms: { termIds: async (actor) => (await institutions.api.listTerms.execute(actor)).map((t) => t.id) },
    files: files.api,
    activity: {
      stats: (institutionId, assignmentIds) => activity().stats(institutionId, assignmentIds),
      hasSubmissions: (institutionId, assignmentId) => activity().hasSubmissions(institutionId, assignmentId),
      hasSentVersions: (institutionId, assignmentId) => activity().hasSentVersions(institutionId, assignmentId),
      studentsWithVersions: (institutionId, assignmentId) =>
        activity().studentsWithVersions(institutionId, assignmentId),
      exemptStudents: (institutionId, assignmentId) => activity().exemptStudents(institutionId, assignmentId),
    },
    grades: {
      hasGrades: (institutionId, assignmentId) => hooks().hasGrades(institutionId, assignmentId),
      rubricChanged: (actor, assignmentId, criteria) => hooks().rubricChanged(actor, assignmentId, criteria),
    },
    notifier,
  });
  const submissions = createSubmissionsModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    ids,
    assignments: assignments.api,
    files: files.api,
    directory: {
      names: async (institutionId, userIds) =>
        new Map(
          (await identity.api.findUsersByIds(institutionId, userIds)).map((u) => [
            u.id,
            { fullName: u.fullName, username: u.displayUsername },
          ]),
        ),
    },
    notifier,
    limits: { maxFiles: async (actor) => (await settingsOf(actor)).maxFilesPerSubmission },
    grades: {
      views: (actor, maxByAssignment, studentId) => {
        if (!gradingApi) throw new Error("El módulo de calificaciones aún no está listo.");
        return gradingApi.gradeViews(actor, maxByAssignment, studentId);
      },
    },
    rateLimiter,
  });
  submissionsApi = submissions.api;

  // ---------- Fase 3: calificación ----------
  const grading = createGradingModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    ids,
    assignments: assignments.api,
    submissions: submissions.api,
    courses: courseAccess,
    people: {
      names: async (institutionId, userIds) =>
        new Map(
          (await identity.api.findUsersByIds(institutionId, userIds)).map((u) => [
            u.id,
            { fullName: u.fullName, username: u.displayUsername },
          ]),
        ),
    },
    settings: { get: async (actor) => settingsOf(actor) },
    notifier,
  });
  gradeHooks = grading.api.hooks;
  gradingApi = grading.api;

  // ---------- Fase 4: exámenes en línea ----------
  const exams = createExamsModule({
    dbContext,
    guards: identity.guards,
    audit,
    clock,
    ids,
    jobs,
    random: new CryptoRandomizer(),
    logger,
    rateLimiter,
    assignments: assignments.api,
    submissions: submissions.api,
    grades: {
      saveQuizGrade: grading.api.saveQuizGrade,
      views: grading.api.gradeViews,
      teacherGrade: grading.api.teacherGrade,
      scale: async (actor) => (await settingsOf(actor)).gradeScale,
      decimals: async (actor) => (await settingsOf(actor)).decimals,
    },
    courses: courseAccess,
    people: {
      names: async (institutionId, userIds) =>
        new Map(
          (await identity.api.findUsersByIds(institutionId, userIds)).map((u) => [
            u.id,
            { fullName: u.fullName, username: u.displayUsername },
          ]),
        ),
    },
  });

  // ---------- Fase 5b: reportes de seguimiento ----------
  const reports = createReportsModule({
    guards: identity.guards,
    collab: {
      courses: courseAccess.courses,
      gradebook: grading.api.gradebook,
      attendance: (institutionId, filter) => attendance.api.records(institutionId, filter),
      termRange: async (actor, termId) => {
        if (termId === "all") return { termId: undefined, from: null, to: null };
        const id = termId ?? (await settingsOf(actor)).currentTermId ?? undefined;
        const term = (await institutions.api.listTerms.execute(actor)).find((t) => t.id === id);
        if (termId && !term) throw new NotFoundError("Periodo no encontrado.");
        return { termId: term?.id, from: term?.startsOn ?? null, to: term?.endsOn ?? null };
      },
      settings: async (actor) => {
        const s = await settingsOf(actor);
        return { riskThreshold: s.riskThreshold, attendanceThreshold: s.attendanceThreshold, decimals: s.decimals };
      },
      workStatus: async (institutionId, courseIds) => {
        const list = await assignments.api.listForCourses(institutionId, courseIds);
        const courseOf = new Map(list.map((a) => [a.id, a.courseId]));
        const subs = await submissions.api.list(institutionId, { assignmentIds: [...courseOf.keys()] });
        const open = subs.filter((x) => x.status === "revision_requested");
        const pendingByStudent = new Map<string, number>();
        for (const x of open) {
          const key = `${courseOf.get(x.assignmentId)}|${x.studentId}`;
          pendingByStudent.set(key, (pendingByStudent.get(key) ?? 0) + 1);
        }
        return { openRevisions: open.length, pendingByStudent };
      },
    },
  });

  const app = createRouter();
  app.use("*", requestId());
  app.use("*", secureHeaders());
  app.use("/api/*", cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use("*", requestLogger(logger));
  // Mutaciones solo desde la web propia (defensa en profundidad contra CSRF, además de SameSite y CORS).
  app.use("/api/*", originGuard(env.WEB_ORIGIN));
  // Tamaño máximo del cuerpo: 5 MB para importaciones y 64 KB para el resto.
  const tooLarge = (c: Context) =>
    c.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "La solicitud es demasiado grande." } }, 413);
  const importLimit = bodyLimit({ maxSize: 5 * 1024 * 1024, onError: tooLarge });
  const defaultLimit = bodyLimit({ maxSize: 64 * 1024, onError: tooLarge });
  app.use("/api/*", (c: Context, next: Next) =>
    c.req.path === "/api/v1/imports" ? importLimit(c, next) : defaultLimit(c, next),
  );
  // Respuestas con datos personales y contraseñas temporales: que no queden en cachés del navegador o de proxies.
  app.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  // Solo se exponen los endpoints de Better Auth que usa ZYNEX; el resto (cambio de correo, de contraseña o de datos)
  // pasaría por alto las reglas y la bitácora de los casos de uso.
  app.post("/api/auth/sign-in/username", identity.signInHandler);
  app.post("/api/auth/sign-out", (c) => identity.authHandler(c.req.raw));
  app.get("/api/auth/get-session", (c) => identity.authHandler(c.req.raw));
  app.route("/api/v1", system.router);
  app.route("/api/v1", identity.router);
  app.route("/api/v1", institutions.router);
  app.route("/api/v1", academic.router);
  app.route("/api/v1", files.router);
  app.route("/api/v1", assignments.router);
  app.route("/api/v1", submissions.router);
  app.route("/api/v1", grading.router);
  app.route("/api/v1", exams.router);
  app.route("/api/v1", messaging.router);
  app.route("/api/v1", attendance.router);
  app.route("/api/v1", reports.router);

  app.doc31("/api/v1/openapi.json", {
    openapi: "3.1.0",
    info: { title: "ZYNEX Académico API", version, description: "API de gestión y seguimiento académico." },
  });

  app.notFound(notFoundHandler);
  app.onError(createErrorHandler(logger));
  return Object.assign(app, {
    /** Tareas periódicas idempotentes (las arranca index.ts; con pg-boss pasarán a trabajos programados). */
    maintenance: { purgeStaleUploads: files.purgeStaleUploads },
    /** Manejadores de trabajos programados (idempotentes). */
    jobs: {
      examAutoSubmit: exams.jobs.autoSubmit,
      examSweep: exams.jobs.sweep,
      /** Anuncios de publicación programada y recordatorios de 24 h (cada 5 min). */
      assignmentNotices: assignments.api.noticesSweep,
    },
  });
}
