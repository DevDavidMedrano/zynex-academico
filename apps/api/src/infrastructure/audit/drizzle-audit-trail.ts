import type { AuditEntry, AuditTrail } from "../../shared/kernel/audit-trail";
import type { DbContext } from "../db/db-context";
import { auditLogs } from "../db/schema";

export class DrizzleAuditTrail implements AuditTrail {
  constructor(private readonly ctx: DbContext) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.ctx
      .executor()
      .insert(auditLogs)
      .values({
        institutionId: entry.institutionId,
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        details: entry.details ?? null,
      });
  }
}
