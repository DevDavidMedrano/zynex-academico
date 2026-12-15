import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { institutions } from "./institutions";

export const ROLES = ["student", "teacher", "institution_admin", "platform_admin"] as const;
export type RoleValue = (typeof ROLES)[number];

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
};

/**
 * Usuarios. Tabla compartida con Better Auth (modelo `user`) más los campos de ZYNEX.
 * - `username` = matrícula o número de empleado normalizado (minúsculas); `displayUsername` = tal como lo captura la escuela.
 * - `email` es obligatorio para Better Auth: se guarda un valor interno no entregable (`*.zynex.invalid`); no se usa correo.
 */
export const users = pgTable(
  "users",
  {
    id: text().primaryKey(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "restrict" }),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    username: text().notNull().unique(),
    displayUsername: text(),
    role: text().$type<RoleValue>().notNull(),
    active: boolean().notNull().default(true),
    mustChangePassword: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    index("users_institution_role_idx").on(t.institutionId, t.role),
    check("users_role_chk", sql`${t.role} in ('student', 'teacher', 'institution_admin', 'platform_admin')`),
  ],
);

/** Sesiones de Better Auth (cookie HttpOnly). */
export const sessions = pgTable(
  "sessions",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Credenciales de Better Auth. ZYNEX solo usa el proveedor `credential` (contraseña). */
export const accounts = pgTable(
  "accounts",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (t) => [index("accounts_user_idx").on(t.userId)],
);

/** Tokens de verificación de Better Auth (no se usan correos, pero la librería requiere la tabla). */
export const verifications = pgTable("verifications", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  ...timestamps,
});

/**
 * Intentos fallidos por clave («login:<matrícula>» o «password:<userId>») para el bloqueo temporal por cuenta.
 * Sin `institution_id`: se consulta antes de saber a qué escuela pertenece la matrícula (el usuario de acceso es global).
 */
export const attemptThrottles = pgTable("attempt_throttles", {
  key: text().primaryKey(),
  failures: smallint().notNull().default(0),
  lockedUntil: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
