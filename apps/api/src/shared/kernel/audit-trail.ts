/** Registro de bitácora (AGENTS.md §17): quién hizo qué y cuándo. Solo inserción. */
export interface AuditEntry {
  institutionId: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
}

export interface AuditTrail {
  record(entry: AuditEntry): Promise<void>;
}
