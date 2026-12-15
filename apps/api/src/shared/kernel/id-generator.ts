/** Generador de identificadores inyectable. */
export interface IdGenerator {
  next(): string;
}
