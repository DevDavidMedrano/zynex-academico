-- Las actividades que ya existían antes de las notificaciones se consideran anunciadas (no se avisa de golpe
-- todo lo publicado) y, si vencen en menos de 24 h o ya vencieron, también recordadas.
UPDATE "assignments" SET "announced_at" = now() WHERE "announced_at" IS NULL;--> statement-breakpoint
UPDATE "assignments" SET "reminded_at" = now() WHERE "reminded_at" IS NULL AND "due_at" <= now() + interval '24 hours';
