import type { DependencyProbe } from "../application/ports/dependency-probe.port";

/**
 * Comprueba que el almacenamiento compatible con S3 responde. Cualquier respuesta HTTP (incluido 403 sin firma)
 * significa que el servicio está arriba; la verificación con credenciales llega con el módulo de archivos (Fase 2).
 */
export class StorageEndpointProbe implements DependencyProbe {
  readonly name = "storage";

  constructor(private readonly endpoint: string) {}

  async check(): Promise<void> {
    const response = await fetch(this.endpoint, { method: "GET" });
    await response.body?.cancel();
  }
}
