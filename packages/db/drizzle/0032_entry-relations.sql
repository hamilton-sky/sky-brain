CREATE TABLE "entry_relations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"from_entry_id" uuid NOT NULL,
	"relation" text NOT NULL,
	"to_entry_id" uuid,
	"until" timestamp with time zone,
	"reason" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"author_kind" text NOT NULL,
	"author" text NOT NULL,
	"on_behalf_of" text NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entry_relations_kind" CHECK ("entry_relations"."relation" in ('replaces', 'contradicts', 'depends_on', 'confirmed_by', 'valid_until')),
	CONSTRAINT "entry_relations_status" CHECK ("entry_relations"."status" in ('proposed', 'approved', 'rejected')),
	CONSTRAINT "entry_relations_target" CHECK (("entry_relations"."relation" = 'valid_until') = ("entry_relations"."to_entry_id" is null and "entry_relations"."until" is not null)),
	CONSTRAINT "entry_relations_not_self" CHECK ("entry_relations"."from_entry_id" <> "entry_relations"."to_entry_id"),
	CONSTRAINT "entry_relations_author_kind" CHECK ("entry_relations"."author_kind" in ('human', 'agent'))
);
--> statement-breakpoint
ALTER TABLE "entry_relations" ADD CONSTRAINT "entry_relations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_relations" ADD CONSTRAINT "entry_relations_from_entry_id_entries_id_fk" FOREIGN KEY ("from_entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry_relations" ADD CONSTRAINT "entry_relations_to_entry_id_entries_id_fk" FOREIGN KEY ("to_entry_id") REFERENCES "public"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_relations_from_idx" ON "entry_relations" USING btree ("from_entry_id");--> statement-breakpoint
CREATE INDEX "entry_relations_to_idx" ON "entry_relations" USING btree ("to_entry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entry_relations_one_live" ON "entry_relations" USING btree ("from_entry_id","relation",coalesce("to_entry_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "entry_relations"."status" <> 'rejected';