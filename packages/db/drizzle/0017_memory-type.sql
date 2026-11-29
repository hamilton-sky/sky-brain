CREATE TYPE "public"."memory_type" AS ENUM('episodic', 'semantic', 'procedural');--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "memory_type" "memory_type";--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "for_agent" text;--> statement-breakpoint
ALTER TABLE "entry_versions" ADD COLUMN "memory_type" "memory_type";--> statement-breakpoint
ALTER TABLE "entry_versions" ADD COLUMN "for_agent" text;