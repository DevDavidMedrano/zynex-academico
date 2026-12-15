import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { institutions } from "./institutions";

/**
 * Bitácora: quién hizo qué y cuándo (AGENTS.md §17). Solo inserción: el código nunca actualiza ni borra filas.
 * `actorId` no tiene llave foránea para conservar el registro aunque el usuario se elimine.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid().primaryKey().defaultRandom(),
    institutionId: uuid()
      .notNull()
      .references(() => institutions.id, { onDelete: "cascade" }),
    actorId: text().notNull(),
    action: text().notNull(),
    entityType: text().notNull(),
    entityId: text(),
    details: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_institution_created_idx").on(t.institutionId, t.createdAt)],
);
