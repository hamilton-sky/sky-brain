CREATE TABLE "keeper_heartbeats" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"last_seen_at" timestamp with time zone,
	"last_seen_by" text,
	"push_day" date,
	"push_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "keeper_settings" (
	"workspace_id" uuid NOT NULL,
	"keeper" text NOT NULL,
	"mode" text NOT NULL,
	"schedule" jsonb NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"last_slot_at" timestamp with time zone,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "keeper_settings_workspace_id_keeper_pk" PRIMARY KEY("workspace_id","keeper"),
	CONSTRAINT "keeper_settings_mode" CHECK ("keeper_settings"."mode" in ('ask', 'auto', 'off'))
);
--> statement-breakpoint
ALTER TABLE "keeper_heartbeats" ADD CONSTRAINT "keeper_heartbeats_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keeper_settings" ADD CONSTRAINT "keeper_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;