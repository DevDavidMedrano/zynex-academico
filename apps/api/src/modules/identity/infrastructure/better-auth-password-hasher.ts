import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { PasswordHasher } from "../application/ports/password.port";

/** Usa el mismo algoritmo que Better Auth (scrypt) para que el inicio de sesión reconozca las contraseñas. */
export class BetterAuthPasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return hashPassword(plain);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return verifyPassword({ hash, password: plain });
  }
}
