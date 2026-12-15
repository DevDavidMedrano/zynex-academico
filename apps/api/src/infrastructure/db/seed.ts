import { randomUUID } from "node:crypto";
import { CreateBucketCommand, PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { readEnv } from "../config/env";
import { createS3Client } from "../storage/s3-client";
import { createDatabase } from "./client";
import { accounts, courses, enrollments, groups, institutions, subjects, terms, users } from "./schema";

/**
 * Datos de desarrollo ficticios tomados de la beta (js/datos.js). Idempotente: solo crea lo que falta.
 * Contraseña de todos los usuarios: SEED_PASSWORD (variable de entorno, solo desarrollo).
 */
const env = readEnv();
if (env.NODE_ENV === "production") {
  console.error("El seed de desarrollo no se ejecuta en producción.");
  process.exit(1);
}
const seedPassword = process.env.SEED_PASSWORD;
if (!seedPassword || seedPassword.length < 8) {
  console.error("Define SEED_PASSWORD (8+ caracteres) en .env para crear los usuarios de ejemplo.");
  process.exit(1);
}

type SeedRole = "student" | "teacher" | "institution_admin";
const PEOPLE: { key: string; username: string; name: string; role: SeedRole }[] = [
  { key: "admin", username: "ADMIN-001", name: "Dirección Colegio Demo", role: "institution_admin" },
  { key: "laura", username: "DOC-0142", name: "Laura Martínez", role: "teacher" },
  { key: "roberto", username: "DOC-0157", name: "Roberto Sánchez", role: "teacher" },
  ...[
    "Juan Pérez",
    "María López",
    "Carlos García",
    "Ana Torres",
    "Luis Hernández",
    "Sofía Ramírez",
    "Diego Martínez",
    "Valeria Cruz",
    "Jorge Ruiz",
    "Fernanda Díaz",
  ].map((name, i) => ({
    key: `a${i + 1}`,
    username: `ZX-2026-${String(i + 1).padStart(4, "0")}`,
    name,
    role: "student" as const,
  })),
];

const COURSES = [
  { subject: "Matemáticas", group: "A", teacher: "laura", students: ["a1", "a2", "a3", "a4"] },
  { subject: "Informática", group: "B", teacher: "laura", students: ["a1", "a5", "a6", "a7"] },
  { subject: "Matemáticas", group: "C", teacher: "laura", students: ["a8", "a9", "a10"] },
  { subject: "Español", group: "A", teacher: "roberto", students: ["a1", "a2", "a3", "a4"] },
];

const { db, sql } = createDatabase(env.DATABASE_URL);
try {
  await db.transaction(async (tx) => {
    let [inst] = await tx.select().from(institutions).limit(1);
    if (!inst) {
      [inst] = await tx
        .insert(institutions)
        .values({ name: "Colegio Demo Zynex", educationLevel: "secondary", gradeScale: 10 })
        .returning();
    }
    if (!inst) throw new Error("No se pudo crear la institución de ejemplo.");
    const institutionId = inst.id;

    for (const [position, name] of ["1er parcial", "2do parcial"].entries()) {
      await tx
        .insert(terms)
        .values({ institutionId, name, position: position + 1 })
        .onConflictDoNothing();
    }
    if (!inst.currentTermId) {
      const [first] = await tx
        .select()
        .from(terms)
        .where(and(eq(terms.institutionId, institutionId), eq(terms.position, 1)));
      if (first)
        await tx.update(institutions).set({ currentTermId: first.id }).where(eq(institutions.id, institutionId));
    }

    const passwordHash = await hashPassword(seedPassword);
    const userIds = new Map<string, string>();
    for (const p of PEOPLE) {
      const username = p.username.toLowerCase();
      const [found] = await tx.select({ id: users.id }).from(users).where(eq(users.username, username));
      let id = found?.id;
      if (!id) {
        id = randomUUID();
        await tx.insert(users).values({
          id,
          institutionId,
          name: p.name,
          email: `${username}@${institutionId}.zynex.invalid`,
          username,
          displayUsername: p.username,
          role: p.role,
          mustChangePassword: false,
        });
        await tx
          .insert(accounts)
          .values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: passwordHash });
      }
      userIds.set(p.key, id);
    }

    const idOf = async (table: typeof groups | typeof subjects, name: string) => {
      await tx.insert(table).values({ institutionId, name }).onConflictDoNothing();
      const [row] = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.institutionId, institutionId), eq(table.name, name)));
      if (!row) throw new Error(`No se encontró ${name}.`);
      return row.id;
    };

    for (const c of COURSES) {
      const subjectId = await idOf(subjects, c.subject);
      const groupId = await idOf(groups, c.group);
      const teacherId = userIds.get(c.teacher);
      if (!teacherId) throw new Error(`Docente desconocido: ${c.teacher}`);
      await tx.insert(courses).values({ institutionId, subjectId, groupId, teacherId }).onConflictDoNothing();
      const [course] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(and(eq(courses.subjectId, subjectId), eq(courses.groupId, groupId)));
      if (!course) throw new Error("No se encontró la clase.");
      for (const s of c.students) {
        const studentId = userIds.get(s);
        if (!studentId) throw new Error(`Alumno desconocido: ${s}`);
        await tx.insert(enrollments).values({ courseId: course.id, studentId, institutionId }).onConflictDoNothing();
      }
    }
  });
  console.log(
    `Seed listo: ${PEOPLE.length} usuarios (admin ADMIN-001, docentes DOC-0142/DOC-0157, alumnos ZX-2026-0001…0010).`,
  );
  // Almacenamiento de desarrollo: bucket privado y CORS para que el navegador suba con URL firmada.
  const s3 = createS3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  });
  await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET })).catch((e: Error) => {
    if (e.name !== "BucketAlreadyOwnedByYou" && e.name !== "BucketAlreadyExists") throw e;
  });
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: env.S3_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: [env.WEB_ORIGIN],
            AllowedMethods: ["PUT", "GET"],
            AllowedHeaders: ["*"],
            MaxAgeSeconds: 600,
          },
        ],
      },
    }),
  );
  console.log(`Almacenamiento listo: bucket ${env.S3_BUCKET}.`);
} finally {
  await sql.end();
}
