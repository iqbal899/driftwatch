CREATE TYPE "public"."body_type" AS ENUM('json', 'form', 'text', 'none');--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_owner_id_users_id_fk";
--> statement-breakpoint
DROP INDEX "test_runs_endpoint_id_idx";--> statement-breakpoint
ALTER TABLE "endpoints" ALTER COLUMN "is_active" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "test_runs" ALTER COLUMN "assertion_results" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "test_runs" ALTER COLUMN "assertion_results" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "test_runs" ALTER COLUMN "response_body" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "endpoints" ADD COLUMN "body_type" "body_type" DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "endpoints" ADD COLUMN "contract_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "endpoints" ADD COLUMN "timeout_ms" integer DEFAULT 10000 NOT NULL;--> statement-breakpoint
ALTER TABLE "endpoints" ADD COLUMN "last_run_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "test_runs" ADD COLUMN "triggered_by" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_triggered_by_users_id_fk" FOREIGN KEY ("triggered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_members_user_id_idx" ON "project_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "endpoints_is_active_idx" ON "endpoints" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "test_runs_endpoint_id_run_at_idx" ON "test_runs" USING btree ("endpoint_id","run_at");