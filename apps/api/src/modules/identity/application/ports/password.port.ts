export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(hash: string, plain: string): Promise<boolean>;
}

/** Genera contraseñas temporales legibles para entregar en papel o en persona. */
export interface TemporaryPasswordGenerator {
  generate(): string;
}
