/** Puerto: comprueba que una dependencia externa (base de datos, almacenamiento) responde. Lanza si no responde. */
export interface DependencyProbe {
  readonly name: string;
  check(): Promise<void>;
}
