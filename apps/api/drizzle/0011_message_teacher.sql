ALTER TABLE "messages" ADD COLUMN "teacher_id" text;--> statement-breakpoint
-- Los mensajes existentes pertenecen al docente actual de su clase.
UPDATE "messages" m SET "teacher_id" = c."teacher_id" FROM "courses" c WHERE c."id" = m."course_id" AND m."teacher_id" IS NULL;
