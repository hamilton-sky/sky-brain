CREATE TABLE "keeper_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"keeper" text NOT NULL,
	"change" jsonb NOT NULL,
	"status" text DEFAULT 'proposed' NOT NULL,
	"author_kind" text NOT NULL,
	"author" text NOT NULL,
	"on_behalf_of" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	CONSTRAINT "keeper_proposals_status" CHECK ("keeper_proposals"."status" in ('proposed', 'approved', 'rejected')),
	CONSTRAINT "keeper_proposals_author_kind" CHECK ("keeper_proposals"."author_kind" in ('human', 'agent'))
);
--> statement-breakpoint
ALTER TABLE "keeper_proposals" ADD CONSTRAINT "keeper_proposals_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;