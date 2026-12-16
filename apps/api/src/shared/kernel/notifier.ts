/** Notificación dentro de la app para uno o varios usuarios. */
export interface NotificationInput {
  userIds: readonly string[];
  text: string;
  /** Ruta de la web a la que lleva (p. ej. «/mis-actividades/<id>»). */
  link?: string;
  /** Evita duplicados si el mismo evento se procesa dos veces (trabajos programados). */
  dedupeKey?: string;
}

/** Se registra dentro de la transacción del caso de uso que la genera (si la operación falla, no se notifica). */
export interface Notifier {
  notify(institutionId: string, notification: NotificationInput): Promise<void>;
}
