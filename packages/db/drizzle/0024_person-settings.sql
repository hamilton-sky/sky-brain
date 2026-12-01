CREATE TABLE "person_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"language" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
