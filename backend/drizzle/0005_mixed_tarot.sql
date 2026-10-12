CREATE TYPE "public"."trigger_type" AS ENUM('manual', 'scheduled');--> statement-breakpoint
CREATE TABLE "test_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"endpoint_id" uuid NOT NULL,
	"trigger_type" "trigger_type" DEFAULT 'manual' NOT NULL,
	"status_code" integer,
	"response_time_ms" integer,
	"passed" boolean,
	"assertion_results" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contract_diff" jsonb,
	"response_body" jsonb,
	"error_message" text,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "test_runs" ADD CONSTRAINT "test_runs_endpoint_id_endpoints_id_fk" FOREIGN KEY ("endpoint_id") REFERENCES "public"."endpoints"("id") ON DELETE cascade ON UPDATE no action;