/** Orden aleatorio (barajar preguntas y opciones de un examen). Se inyecta para poder probar sin azar. */
export interface Randomizer {
  shuffle<T>(items: readonly T[]): T[];
}
