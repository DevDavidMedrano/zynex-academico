/** Límite de frecuencia por clave (usuario, usuario+actividad…) en una ventana fija. */
export interface RateLimiter {
  /** Cuenta un uso; lanza RateLimitedError si se excede `limit` en la ventana actual. */
  consume(key: string, limit: number, windowSeconds: number): Promise<void>;
}
