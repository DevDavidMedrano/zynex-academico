ALTER TABLE "institutions" DROP CONSTRAINT "institutions_education_level_chk";--> statement-breakpoint
ALTER TABLE "institutions" ALTER COLUMN "education_level" SET DEFAULT 'secondary';--> statement-breakpoint
-- Convierte los valores existentes (antes en español) antes de la nueva restricción.
UPDATE "institutions" SET "education_level" = CASE "education_level" WHEN 'primaria' THEN 'primary' WHEN 'secundaria' THEN 'secondary' WHEN 'universidad' THEN 'university' ELSE "education_level" END;--> statement-breakpoint
ALTER TABLE "institutions" ADD CONSTRAINT "institutions_education_level_chk" CHECK ("institutions"."education_level" in ('primary', 'secondary', 'university'));