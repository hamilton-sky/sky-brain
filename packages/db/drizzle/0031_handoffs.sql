CREATE TABLE "handoffs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"goal_id" uuid,
	"hat_id" uuid,
	"author_kind" text NOT NULL,
	"author" text NOT NULL,
	"on_behalf_of" text NOT NULL,
	"summary" text NOT NULL,
	"done" text[] DEFAULT '{}' NOT NULL,
	"in_progress" text[] DEFAULT '{}' NOT NULL,
	"blocked" text[] DEFAULT '{}' NOT NULL,
	"decisions" text[] DEFAULT '{}' NOT NULL,
	"next" text NOT NULL,
	"refs" text[] DEFAULT '{}' NOT NULL,
	"branch" text,
	"quarantined_because" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "handoffs_author_kind" CHECK ("handoffs"."author_kind" in ('human', 'agent'))
);
--> statement-breakpoint
ALTER TABLE "handoffs" ADD CONSTRAINT "handoffs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "handoffs" ADD CONSTRAINT "handoffs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "handoffs_project_idx" ON "handoffs" USING btree ("project_id","created_at");--> statement-breakpoint
-- A handoff is never edited (D83): the next one supersedes it. Deleting its project removes it.
CREATE FUNCTION handoffs_no_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'handoffs are append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER handoffs_no_update
  BEFORE UPDATE ON handoffs
  FOR EACH ROW EXECUTE FUNCTION handoffs_no_update();
