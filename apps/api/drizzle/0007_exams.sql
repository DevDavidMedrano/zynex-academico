CREATE TABLE "quiz_attempts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"institution_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"student_id" text NOT NULL,
	"number" smallint NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"auto_submitted" boolean DEFAULT false NOT NULL,
	"late" boolean DEFAULT false NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"question_order" jsonb NOT NULL,
	"option_order" jsonb NOT NULL,
	"scores" jsonb,
	"total" numeric(7, 3),
	"pending" boolean DEFAULT false NOT NULL,
	"version_number" smallint,
	CONSTRAINT "quiz_attempts_number_uq" UNIQUE("assignment_id","student_id","number")
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"assignment_id" uuid PRIMARY KEY NOT NULL,
	"institution_id" uuid NOT NULL,
	"duration_minutes" smallint NOT NULL,
	"shuffle" boolean DEFAULT false NOT NULL,
	"grading" text NOT NULL,
	"show_answers" text NOT NULL,
	"publish" text NOT NULL,
	"questions" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quizzes_grading_chk" CHECK ("quizzes"."grading" in ('automatic', 'manual')),
	CONSTRAINT "quizzes_show_answers_chk" CHECK ("quizzes"."show_answers" in ('after_due', 'never')),
	CONSTRAINT "quizzes_publish_chk" CHECK ("quizzes"."publish" in ('on_grade', 'batch')),
	CONSTRAINT "quizzes_duration_chk" CHECK ("quizzes"."duration_minutes" between 0 and 300)
);
--> statement-breakpoint
ALTER TABLE "grades" ADD COLUMN "pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_student_id_users_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_assignment_id_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_institution_id_institutions_id_fk" FOREIGN KEY ("institution_id") REFERENCES "public"."institutions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quiz_attempts_open_idx" ON "quiz_attempts" USING btree ("ends_at") WHERE "quiz_attempts"."submitted_at" is null;