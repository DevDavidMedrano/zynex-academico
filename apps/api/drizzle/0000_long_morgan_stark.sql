CREATE TABLE "institutions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"education_level" text DEFAULT 'secundaria' NOT NULL,
	"grade_scale" smallint DEFAULT 10 NOT NULL,
	"passing_grade" numeric(5, 2) DEFAULT '6' NOT NULL,
	"decimals" smallint DEFAULT 1 NOT NULL,
	"timezone" text DEFAULT 'America/Mexico_City' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "institutions_grade_scale_chk" CHECK ("institutions"."grade_scale" in (10, 100)),
	CONSTRAINT "institutions_education_level_chk" CHECK ("institutions"."education_level" in ('primaria', 'secundaria', 'universidad')),
	CONSTRAINT "institutions_decimals_chk" CHECK ("institutions"."decimals" between 0 and 2),
	CONSTRAINT "institutions_passing_grade_chk" CHECK ("institutions"."passing_grade" >= 0 and "institutions"."passing_grade" <= "institutions"."grade_scale")
);
