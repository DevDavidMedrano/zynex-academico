CREATE TABLE "course_weightings" (
	"course_id" uuid PRIMARY KEY NOT NULL,
	"institution_id" uuid NOT NULL,
	"homework" smallint NOT NULL,
	"exams" smallint NOT NULL,
	"projects" smallint NOT NULL,
	"participation" smallint NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_weightings_sum_chk" CHECK ("course_weightings"."homework" + "course_weightings"."exams" + "course_weightings"."projects" + "course_weightings"."participation" = 100)
);
--> statement-breakpoint
CREATE TABLE "grades" (
	"id" uuid PRIMARY KEY NOT NULL,
	"institution_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"points" numeric(7, 3) NOT NULL,
	"rubric_scores" jsonb,
	"qualitative_level" text,
	"feedback" text DEFAULT '' NOT NULL,
	"private_note" text DEFAULT '' NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"graded_version" smallint,
	"late" boolean DEFAULT false NOT NULL,
	"penalty_pct" smallint DEFAULT 0 NOT NULL,
	"needs_review" boolean DEFAULT false NOT NULL,
	"graded_by" text NOT NULL,
	"graded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "grades_assignment_student_uq" UNIQUE("assignment_id","student_id"),
	CONSTRAINT "grades_points_chk" CHECK ("grades"."points" >= 0),
	CONSTRAINT "grades_penalty_chk" CHECK ("grades"."penalty_pct" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "rubric_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"institution_id" uuid NOT NULL,
	"name" text NOT NULL,
	"criteria" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rubric_templates_name_uq" UNIQUE("institution_id","name")
);
--> statement-breakpoint
ALTER TABLE "assignments" ADD COLUMN "rubric" jsonb;--> statement-breakpoint
ALTER TABLE "course_weightings" ADD CONSTRAINT "course_weightings_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_weightings" ADD CONSTRAINT "course_weightings_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grades" ADD CONSTRAINT "grades_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rubric_templates" ADD CONSTRAINT "rubric_templates_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grades_student_idx" ON "grades" USING btree ("institution_id","student_id");