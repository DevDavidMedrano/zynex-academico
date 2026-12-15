import { randomInt } from "node:crypto";
import type { TemporaryPasswordGenerator } from "../application/ports/password.port";

// Sin caracteres que se confunden al leerlos en papel (0/O, 1/l/I).
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";

const pick = (alphabet: string, n: number) =>
  Array.from({ length: n }, () => alphabet[randomInt(alphabet.length)]).join("");

/** Contraseñas temporales como «Kq-4827-mtrx» (12 caracteres, letras y números, generadas con CSPRNG). */
export class ReadableTemporaryPasswordGenerator implements TemporaryPasswordGenerator {
  generate(): string {
    return `${pick(UPPER, 1)}${pick(LOWER, 1)}-${pick(DIGITS, 4)}-${pick(LOWER, 4)}`;
  }
}
