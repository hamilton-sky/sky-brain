ALTER TABLE "approval_requests" ADD COLUMN "requester_client_id" text;--> statement-breakpoint
ALTER TABLE "approval_requests" ADD COLUMN "requester_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "approval_requests" ADD COLUMN "requester_hat_id" uuid;--> statement-breakpoint
ALTER TABLE "approval_requests" ADD COLUMN "notice_acknowledged_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "approval_requests_notice_idx" ON "approval_requests" USING btree ("on_behalf_of","requester_client_id","requester_profile_id","requester_hat_id","decided_at","id") WHERE "approval_requests"."requester_client_id" is not null and "approval_requests"."decided_at" is not null and "approval_requests"."notice_acknowledged_at" is null;