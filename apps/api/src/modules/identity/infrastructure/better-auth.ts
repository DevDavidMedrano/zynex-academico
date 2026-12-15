import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { username } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import type { Database } from "../../../infrastructure/db/client";
import { accounts, sessions, users, verifications } from "../../../infrastructure/db/schema";

export interface AuthConfig {
  db: Database;
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
  production: boolean;
  /** Cabecera de donde Better Auth toma la IP del cliente (la fija el manejador de inicio de sesión). */
  clientIpHeader: string;
}

/**
 * Better Auth: solo inicio de sesión con matrícula y contraseña, sesiones en cookie HttpOnly y límite de intentos.
 * El registro público está desactivado: las cuentas las crea el administrador de la escuela.
 */
export function createAuth({ db, secret, baseURL, trustedOrigins, production, clientIpHeader }: AuthConfig) {
  return betterAuth({
    appName: "ZYNEX Académico",
    baseURL,
    basePath: "/api/auth",
    secret,
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 30,
        // Igual que el dominio: las matrículas llevan guiones (ZX-2026-0001), que el validador por defecto rechaza.
        usernameValidator: (value) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value),
      }),
    ],
    user: {
      additionalFields: {
        institutionId: { type: "string", required: true, input: false },
        role: { type: "string", required: true, input: false },
        active: { type: "boolean", required: true, input: false },
        mustChangePassword: { type: "boolean", required: true, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      // Por IP, alto a propósito: un salón entero comparte la IP pública. El bloqueo por cuenta lo hace
      // AttemptLimiter (presentation/sign-in.handler.ts).
      customRules: { "/sign-in/username": { window: 60, max: 60 }, "/sign-in/email": { window: 60, max: 5 } },
    },
    advanced: {
      cookiePrefix: "zynex",
      // Secure siempre que la URL pública sea HTTPS (no depende de que NODE_ENV esté bien definido).
      useSecureCookies: production || baseURL.startsWith("https://"),
      // La pone el manejador de inicio de sesión con la IP real del socket (o de un proxy de confianza).
      ipAddress: { ipAddressHeaders: [clientIpHeader] },
    },
    databaseHooks: {
      session: {
        create: {
          // Una cuenta desactivada no puede iniciar sesión aunque la contraseña sea correcta.
          before: async (session) => {
            const [user] = await db.select({ active: users.active }).from(users).where(eq(users.id, session.userId));
            if (!user?.active) {
              throw new APIError("FORBIDDEN", {
                message: "Tu cuenta está desactivada. Acude a la dirección de tu escuela.",
              });
            }
            return { data: session };
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
