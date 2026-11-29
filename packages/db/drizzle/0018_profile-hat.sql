ALTER TABLE "agent_profiles" ADD COLUMN "hat_id" uuid;--> statement-breakpoint
ALTER TABLE "agent_profiles" ADD COLUMN "template" text;--> statement-breakpoint
ALTER TABLE "agent_profiles" ADD CONSTRAINT "agent_profiles_hat_id_hats_id_fk" FOREIGN KEY ("hat_id") REFERENCES "public"."hats"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_profiles" ADD CONSTRAINT "agent_profiles_keeper_no_hat" CHECK ("agent_profiles"."kind" <> 'steward' or "agent_profiles"."hat_id" is null);