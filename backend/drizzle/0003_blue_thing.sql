CREATE TYPE "public"."project_member_role" AS ENUM('OWNER', 'MEMBER');--> statement-breakpoint
ALTER TABLE "project_members" ADD COLUMN "role" "project_member_role" DEFAULT 'MEMBER' NOT NULL;